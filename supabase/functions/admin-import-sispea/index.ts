// Import SISPEA (prix de l'eau du robinet) : seule porte d'écriture des tables tap_water_*.
// Appelée par scripts/import-sispea.ts. La clé service ne quitte jamais le serveur.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';

// Clé publique de signature d'un import ponctuel. Vide = désactivée (cas normal).
const BOOTSTRAP_PUBLIC_KEY = '';
const SIGNATURE_MAX_AGE_MS = 10 * 60 * 1000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const n = z.number().finite().nullable().optional();
const i = z.number().int().nullable().optional();
const s = z.string().max(500).nullable().optional();
const anomaly = z.enum(['zero', 'above_10']).nullable().optional();
const competence = z.enum(['AEP', 'AC']);
const year = z.number().int().min(2008).max(2100);
const insee = z.string().regex(/^[0-9AB]{5}$/);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();

const TABLES = {
  tap_water_services: {
    onConflict: 'year,competence,service_id',
    row: z.object({
      year, competence, service_id: z.number().int(),
      collectivity_id: i, collectivity_name: s, collectivity_type: s, service_name: s, dept_code: s,
      management_mode: s, operator_status: s, operator_name: s, management_start: dateStr, management_end: dateStr,
      population: i, price_raw: n, price_ttc_m3: n, price_anomaly: anomaly,
      bill_120_operator_ht: n, bill_120_collectivity_ht: n, bill_120_taxes: n,
      fixed_part_operator_ht: n, fixed_part_collectivity_ht: n, vat_rate: n, data_status: s,
    }),
  },
  tap_water_commune_services: {
    onConflict: 'year,competence,insee_code,service_id',
    row: z.object({
      year, competence, insee_code: insee, service_id: z.number().int(),
      adhesion_type: s, sector: s, missions: z.array(z.string().max(40)).max(6),
      zones: z.array(z.object({ label: z.string().max(300).nullable(), price: z.number().finite().nullable() })).max(5),
      price_raw: n, price_ttc_m3: n, price_anomaly: anomaly,
    }),
  },
  tap_water_communes: {
    onConflict: 'year,insee_code',
    row: z.object({
      year, insee_code: insee, name: z.string().min(1).max(200), name_search: z.string().max(200),
      dept_code: z.string().min(2).max(3), region_code: s, population: i,
      postal_codes: z.array(z.string().regex(/^\d{5}$/)).max(60),
      latitude: n, longitude: n, geo_matched: z.boolean(),
    }),
  },
} as const;

const Body = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('upsert'),
    table: z.enum(['tap_water_services', 'tap_water_commune_services', 'tap_water_communes']),
    import_id: z.string().uuid(),
    rows: z.array(z.unknown()).min(1).max(1000),
  }),
  z.object({
    op: z.literal('finalize'),
    year,
    import_id: z.string().uuid(),
    files: z.array(z.object({
      source_file: z.string().max(200),
      dataset_date: z.string().datetime().nullable(),
      rows_count: z.number().int().nonnegative(),
    })).max(10),
    details: z.record(z.unknown()).optional(),
  }),
]);

const b64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

async function signedByBootstrapKey(req: Request, rawBody: string): Promise<boolean> {
  if (!BOOTSTRAP_PUBLIC_KEY) return false;
  const sig = req.headers.get('x-sispea-signature');
  const ts = req.headers.get('x-sispea-ts');
  if (!sig || !ts) return false;
  const age = Math.abs(Date.now() - Number(ts));
  if (!Number.isFinite(age) || age > SIGNATURE_MAX_AGE_MS) return false;
  try {
    const key = await crypto.subtle.importKey('raw', b64ToBytes(BOOTSTRAP_PUBLIC_KEY), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, b64ToBytes(sig), new TextEncoder().encode(`${ts}.${rawBody}`));
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) return json({ ok: false, error: 'Configuration serveur manquante' }, 500);

  const rawBody = await req.text();
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  // --- Appelant autorisé : clé service (tâche serveur), administrateur connecté, ou signature du premier import ---
  let authorized = await signedByBootstrapKey(req, rawBody);
  if (!authorized) {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ ok: false, error: 'Unauthorized' }, 401);
    const token = authHeader.slice(7);
    if (token === SERVICE_KEY) {
      authorized = true;
    } else {
      const authClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
      const { data, error } = await authClient.auth.getClaims(token);
      if (error || !data?.claims?.sub) return json({ ok: false, error: 'Unauthorized' }, 401);
      const { data: isAdmin, error: roleError } = await admin.rpc('has_admin_role', { check_user_id: data.claims.sub });
      if (roleError) return json({ ok: false, error: 'Role check failed' }, 500);
      if (!isAdmin) return json({ ok: false, error: 'Forbidden' }, 403);
      authorized = true;
    }
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return json({ ok: false, error: 'JSON invalide' }, 400);
  }
  const parsed = Body.safeParse(parsedJson);
  if (!parsed.success) return json({ ok: false, error: parsed.error.flatten() }, 400);
  const body = parsed.data;

  if (body.op === 'upsert') {
    const def = TABLES[body.table];
    const rows = z.array(def.row).safeParse(body.rows);
    if (!rows.success) return json({ ok: false, error: rows.error.issues.slice(0, 5) }, 400);
    const stamped = rows.data.map((r) => ({ ...r, import_id: body.import_id, updated_at: new Date().toISOString() }));
    const { error } = await admin.from(body.table).upsert(stamped as never, { onConflict: def.onConflict });
    if (error) {
      console.error('upsert failed', body.table, error);
      return json({ ok: false, error: error.message }, 500);
    }
    return json({ ok: true, table: body.table, rows: stamped.length });
  }

  const { data: finalize, error: finalizeError } = await admin.rpc('tap_water_finalize_import', {
    p_year: body.year,
    p_import_id: body.import_id,
  });
  if (finalizeError) {
    console.error('finalize failed', finalizeError);
    return json({ ok: false, error: finalizeError.message }, 500);
  }
  if (body.files.length) {
    const { error } = await admin.from('tap_water_imports').insert(
      body.files.map((f) => ({ ...f, import_id: body.import_id, year: body.year, status: 'ok', details: body.details ?? null })),
    );
    if (error) return json({ ok: false, error: error.message }, 500);
  }
  return json({ ok: true, finalize });
});
