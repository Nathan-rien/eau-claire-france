import { classifyOsm, type OsmNode } from './osm.ts';
export type ImportErrorCode = 'rate_limit' | 'timeout' | 'upstream_http' | 'invalid_response' | 'database' | 'network';
export class ImportError extends Error {
  constructor(message: string, public code: ImportErrorCode, public retryable = true, public retryAfterMs = 2000) {
    super(message);
  }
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
