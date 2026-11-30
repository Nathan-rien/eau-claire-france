import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { osmWaterPoint, type OsmNode } from './osm.ts';
import { ImportError, parseOverpass, httpImportError } from './overpass.ts';
import { OSM_CATEGORIES, buildCategoryQuery, isOsmCategory, type OsmCategory } from './categories.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

// France métropolitaine (approximatif)
const DEFAULT_BBOX = { south: 41.0, west: -5.5, north: 51.5, east: 10.0 };
// 1 seule sous-zone par appel : reste largement sous la limite de temps
// de la passerelle Edge Function (sinon la requête est coupée côté client).
const DEFAULT_TILES_PER_RUN = 1;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchTile(
  category: OsmCategory,
  s: number,
  w: number,
  n: number,
  e: number,
  attempt = 0
): Promise<OsmNode[]> {
  try {
    const url = new URL(OVERPASS_URLS[attempt % OVERPASS_URLS.length]);
    url.searchParams.set('data', buildCategoryQuery(category, s, w, n, e));
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        // Overpass refuse les requêtes sans User-Agent identifiable (406)
        'User-Agent': 'infoeau.fr water-points import/1.0',
      },
      // La plateforme arrête les fonctions longues sans leur laisser répondre.
      // Une tentative courte laisse le client relancer proprement la zone.
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw httpImportError(res.status, res.headers.get('Retry-After'));
    }
    let data: unknown;
    try { data = await res.json(); } catch { throw new ImportError('Réponse OpenStreetMap non JSON', 'invalid_response'); }
    return parseOverpass(data);
  } catch (err) {
    const message = (err as Error)?.message || 'Unknown Overpass error';
    console.error(`Overpass tile failed (${s},${w},${n},${e}): ${message}`);
    if (err instanceof ImportError) throw err;
    throw new ImportError(`OpenStreetMap : ${message}`, /timeout|abort/i.test(message) ? 'timeout' : 'network');
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');
    const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) {
      return json({ ok: false, error: 'Import indisponible : configuration serveur manquante' }, 500);
    }

    // --- Authentification : administrateur connecté uniquement ---
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return json({ ok: false, error: 'Unauthorized' }, 401);
    }
    const token = authHeader.replace('Bearer ', '');
    const authClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claimsData, error: claimsError } =
      await authClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims?.sub) {
      return json({ ok: false, error: 'Unauthorized' }, 401);
    }
    const userId = claimsData.claims.sub as string;

    const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { persistSession: false },
    });
    const { data: isAdmin, error: roleError } = await admin.rpc(
      'has_admin_role',
      { check_user_id: userId }
    );
    if (roleError) {
      console.error('Role check failed:', roleError);
      return json({ ok: false, error: 'Role check failed' }, 500);
    }
    if (!isAdmin) {
      return json({ ok: false, error: 'Forbidden' }, 403);
    }

    // --- Paramètres ---
    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const bbox = { ...DEFAULT_BBOX, ...(body.bbox as object | undefined) };
    if (![bbox.south, bbox.west, bbox.north, bbox.east].every(Number.isFinite) || bbox.south >= bbox.north || bbox.west >= bbox.east || bbox.south < -90 || bbox.north > 90 || bbox.west < -180 || bbox.east > 180) {
      return json({ ok: false, error: 'Périmètre invalide', retryable: false }, 400);
    }
    const clamp = (v: unknown, def: number, min: number, max: number) => {
      const n = Number(v ?? def);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
    };
    const rawCategory = body.category ?? 'potables';
    if (!isOsmCategory(rawCategory)) return json({ ok: false, error: 'Catégorie inconnue', retryable: false }, 400);
    const category: OsmCategory = rawCategory;
    const grid = clamp(body.grid, OSM_CATEGORIES[category].grid, 1, 40);
    const attempt = clamp(body.attempt, 0, 0, 10);
    const totalTiles = grid * grid;
    const tileStart = clamp(body.tile_start, 0, 0, totalTiles - 1);
    const tileCount = clamp(
      body.tile_count,
      DEFAULT_TILES_PER_RUN,
      1,
      1
    );
    const tileEnd = Math.min(totalTiles, tileStart + tileCount);

    const latStep = (bbox.north - bbox.south) / grid;
    const lngStep = (bbox.east - bbox.west) / grid;

    let totalReceived = 0;
    let created = 0;
    let updated = 0;
    let tilesQueried = 0;

    for (let t = tileStart; t < tileEnd; t++) {
      const i = Math.floor(t / grid);
      const j = t % grid;
      const s = bbox.south + i * latStep;
      const n = s + latStep;
      const w = bbox.west + j * lngStep;
      const e = w + lngStep;

      if (tilesQueried > 0) await sleep(1100); // >= 1s entre deux requêtes
      const nodes = await fetchTile(category, s, w, n, e, attempt);
      tilesQueried++;
      totalReceived += nodes.length;
      console.log(`Tile ${t + 1}/${totalTiles}: ${nodes.length} nodes`);

      if (nodes.length === 0) continue;

      const rows = nodes.map(osmWaterPoint);

      // Points déjà connus (pour distinguer créés / mis à jour)
      const existing = new Set<string>();
      for (let k = 0; k < rows.length; k += 800) {
        const refs = rows.slice(k, k + 800).map((r) => r.source_ref);
        const { data, error } = await admin
          .from('water_points')
          .select('source_ref')
          .in('source_ref', refs);
        if (error) throw new ImportError(`Lecture des points existants : ${error.message}`, 'database', false);
        (data || []).forEach((r) => r.source_ref && existing.add(r.source_ref));
      }

      for (let k = 0; k < rows.length; k += 500) {
        const chunk = rows.slice(k, k + 500);
        const { error } = await admin
          .from('water_points')
          .upsert(chunk, { onConflict: 'source_ref' });
        if (error) throw new ImportError(`Enregistrement des points : ${error.message}`, 'database', false);
      }

      const tileUpdated = rows.filter((r) => existing.has(r.source_ref)).length;
      updated += tileUpdated;
      created += rows.length - tileUpdated;
    }

    const nextTile = tileEnd < totalTiles ? tileEnd : null;

    return json({
      ok: true,
      total_received: totalReceived,
      created,
      updated,
      grid,
      category,
      tiles_queried: tilesQueried,
      tile_start: tileStart,
      next_tile: nextTile,
      done: nextTile === null,
    });
  } catch (error) {
    console.error('OSM import error:', error);
    return json(
      { ok: false, error: (error as Error)?.message || 'Unknown error', error_code: error instanceof ImportError ? error.code : 'internal', retryable: error instanceof ImportError && error.retryable, retry_after_ms: error instanceof ImportError ? error.retryAfterMs : 0 },
      error instanceof ImportError && error.retryable ? 503 : 500
    );
  }
});
