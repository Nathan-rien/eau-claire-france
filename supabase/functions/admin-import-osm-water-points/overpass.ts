import { classifyOsm, type OsmNode } from './osm.ts';
export type ImportErrorCode = 'rate_limit' | 'timeout' | 'upstream_http' | 'invalid_response' | 'database' | 'network';
export class ImportError extends Error {
  constructor(message: string, public code: ImportErrorCode, public retryable = true, public retryAfterMs = 2000) {
    super(message);
  }
}

export const OVERPASS_USER_AGENT = 'infoeau.fr water-points import/1.1 (+https://infoeau.fr)';
export const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
] as const;

export const overpassUrlsForAttempt = (attempt = 0) => {
  const offset = ((Math.trunc(attempt) % OVERPASS_URLS.length) + OVERPASS_URLS.length) % OVERPASS_URLS.length;
  return OVERPASS_URLS.map((_, index) => OVERPASS_URLS[(index + offset) % OVERPASS_URLS.length]);
};

type OverpassFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export async function fetchOverpass(query: string, attempt = 0, fetcher: OverpassFetch = fetch): Promise<OsmNode[]> {
  let lastError: ImportError | null = null;
  for (const url of overpassUrlsForAttempt(attempt)) {
    try {
      const res = await fetcher(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': OVERPASS_USER_AGENT,
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) throw httpImportError(res.status, res.headers.get('Retry-After'));
      let data: unknown;
      try { data = await res.json(); } catch { throw new ImportError('Réponse OpenStreetMap non JSON', 'invalid_response'); }
      return parseOverpass(data);
    } catch (err) {
      const message = (err as Error)?.message || 'Unknown Overpass error';
      console.error(`Overpass failed on ${url}: ${message}`);
      lastError = err instanceof ImportError
        ? err
        : new ImportError(`OpenStreetMap : ${message}`, /timeout|timed out|abort/i.test(message) ? 'timeout' : 'network');
      if (!lastError.retryable) throw lastError;
    }
  }
  throw lastError ?? new ImportError('Aucun serveur OpenStreetMap disponible', 'network');
}

// deno-lint-ignore no-explicit-any
type RawElement = any;
export function parseOverpass(data: unknown): OsmNode[] {
  if (!data || typeof data !== 'object') throw new ImportError('Réponse OpenStreetMap invalide', 'invalid_response');
  const value = data as { elements?: unknown; remark?: string };
  if (value.remark) throw new ImportError(value.remark, /timed out|timeout/i.test(value.remark) ? 'timeout' : 'upstream_http');
  if (!Array.isArray(value.elements)) throw new ImportError('Liste de points absente', 'invalid_response');
  const out: OsmNode[] = [];
  for (const el of value.elements as RawElement[]) {
    if (!el || !['node', 'way', 'relation'].includes(el.type) || !Number.isFinite(el.id)) continue;
    // Ways and relations come with `out center`: their position is the centre.
    const lat = el.type === 'node' ? el.lat : el.center?.lat;
    const lon = el.type === 'node' ? el.lon : el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !classifyOsm(el.tags)) continue;
    out.push({ id: el.id, osmType: el.type, lat, lon, tags: el.tags });
  }
  return out;
}
export function httpImportError(status: number, retryAfter: string | null) {
  return new ImportError(`Overpass HTTP ${status}`, status === 429 ? 'rate_limit' : 'upstream_http', status === 429 || status === 406 || status >= 500, Math.min(60000, Math.max(2000, Number(retryAfter) * 1000 || 2000)));
}
