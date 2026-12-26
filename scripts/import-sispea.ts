/**
 * Import annuel, rejouable, des prix de l'eau du robinet (open data SISPEA – OFB, Licence Ouverte).
 *
 *   bun scripts/import-sispea.ts --year 2024            # import complet
 *   bun scripts/import-sispea.ts --year 2024 --dry-run  # lecture et contrôles seulement
 *
 * Écriture : uniquement via la fonction serveur admin-import-sispea. L'appelant s'identifie avec
 * SUPABASE_SERVICE_ROLE_KEY (tâche serveur) ou SISPEA_ADMIN_JWT (administrateur connecté),
 * lus dans l'environnement : aucun secret dans le dépôt.
 * Aucune donnée n'est inventée : une valeur absente de la source reste vide.
 */
import { createHash, createPrivateKey, randomUUID, sign } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as XLSX from "xlsx";
import {
  deptFromInsee, int, isoDate, nameSearch, normalizeInsee, num, parsePrice, parseSispeaId, text,
  type PriceAnomaly,
} from "./sispea/normalize";

type Competence = "AEP" | "AC";
type Row = unknown[];

const USER_AGENT = "infoeau.fr sispea import/1.0 (+https://infoeau.fr)";
const BASE = "https://www.services.eaufrance.fr/documents";
const GEO_URL =
  "https://geo.api.gouv.fr/communes?fields=nom,code,codesPostaux,centre,codeRegion&type=commune-actuelle,arrondissement-municipal";
const BATCH = 500;

const args = process.argv.slice(2);
const argValue = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const YEAR = Number(argValue("--year") ?? 2024);
const DRY_RUN = args.includes("--dry-run");
const CACHE = argValue("--dir") ?? join(tmpdir(), `sispea-${YEAR}`);
if (!Number.isInteger(YEAR) || YEAR < 2008) throw new Error("Année invalide");

const P = {
  AEP: { priceCol: "D102.0", missions: ["Production", "Transfert", "Distribution"] },
  AC: { priceCol: "D204.0", missions: ["Collecte", "Transport", "Dépollution"] },
} as const;

// ---------- Téléchargement ----------
async function download(path: string, name: string): Promise<Buffer> {
  mkdirSync(CACHE, { recursive: true });
  const file = join(CACHE, name);
  if (existsSync(file)) return readFileSync(file);
  const res = await fetch(`${BASE}/${path}`, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`Téléchargement impossible (${res.status}) : ${path}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(file, buf);
  return buf;
}

function unzipSingle(zip: Buffer, ext: string): Buffer {
  const cfb = XLSX.CFB.read(zip, { type: "buffer" });
  const idx = cfb.FullPaths.findIndex((p) => p.toLowerCase().endsWith(ext));
  if (idx < 0) throw new Error(`Archive sans fichier ${ext}`);
  return Buffer.from(cfb.FileIndex[idx].content as Uint8Array);
}

// ---------- Lecture ----------
interface Table { header: string[]; rows: Row[]; col: (prefix: string) => number }

function sheetTable(wb: XLSX.WorkBook, sheetPrefix: string, file: string): Table {
  const name = wb.SheetNames.find((n) => n.startsWith(sheetPrefix));
  if (!name) throw new Error(`${file} : feuille « ${sheetPrefix} » absente`);
  const all = XLSX.utils.sheet_to_json<Row>(wb.Sheets[name], { header: 1, defval: null, raw: true });
  const header = (all[0] ?? []).map((h) => String(h ?? "").trim());
  const col = (prefix: string) => {
    const i = header.findIndex((h) => h === prefix);
    const j = i >= 0 ? i : header.findIndex((h) => h.startsWith(prefix));
    if (j < 0) throw new Error(`${file} / ${name} : colonne « ${prefix} » absente — format SISPEA modifié, import arrêté`);
    return j;
  };
  return { header, rows: all.slice(1).filter((r) => r.some((v) => v !== null && v !== "")), col };
}

function datasetDate(wb: XLSX.WorkBook): string | null {
  const name = wb.SheetNames.find((n) => n.toLowerCase().startsWith("meta") || n.toLowerCase().startsWith("méta"));
  if (!name) return null;
  const rows = XLSX.utils.sheet_to_json<Row>(wb.Sheets[name], { header: 1, defval: null, raw: true });
  for (const r of rows) {
    const i = r.findIndex((v) => typeof v === "string" && v.startsWith("Date du jeu de données"));
    if (i >= 0) {
      const v = r.slice(i + 1).find((x) => x !== null && x !== "");
      if (v instanceof Date) return v.toISOString();
    }
  }
  return null;
}

// ---------- Modèle ----------
interface Service {
  year: number; competence: Competence; service_id: number;
  collectivity_id: number | null; collectivity_name: string | null; collectivity_type: string | null;
  service_name: string | null; dept_code: string | null; management_mode: string | null;
  operator_status: string | null; operator_name: string | null;
  management_start: string | null; management_end: string | null; population: number | null;
  price_raw: number | null; price_ttc_m3: number | null; price_anomaly: PriceAnomaly;
  bill_120_operator_ht: number | null; bill_120_collectivity_ht: number | null; bill_120_taxes: number | null;
  fixed_part_operator_ht: number | null; fixed_part_collectivity_ht: number | null; vat_rate: number | null;
  data_status: string | null;
}
interface Link {
  year: number; competence: Competence; insee_code: string; service_id: number;
  adhesion_type: string | null; sector: string | null; missions: string[];
  zones: { label: string | null; price: number | null }[];
  price_raw: number | null; price_ttc_m3: number | null; price_anomaly: PriceAnomaly;
}
interface Commune {
  year: number; insee_code: string; name: string; name_search: string; dept_code: string;
  region_code: string | null; population: number | null; postal_codes: string[];
  latitude: number | null; longitude: number | null; geo_matched: boolean;
}

const dept = (v: unknown): string | null => {
  const s = text(v);
  if (!s) return null;
  const d = s.replace(/\.0$/, "").toUpperCase();
  // « 001 » (siège) → « 01 » ; « 971 » inchangé ; « 1 » → « 01 »
  if (/^0\d{2}$/.test(d)) return d.slice(1);
  return d.length === 1 ? `0${d}` : d;
};

async function loadCompetence(competence: Competence) {
  const p = P[competence];
  const tarifsName = `tarifs_${competence}_${YEAR}.xls`;
  const compName = `CompositionCommunaleServices_${competence}_${YEAR}.zip`;
  const [tarifsBuf, compZip] = await Promise.all([
    download(`tarifsDescriptions/${tarifsName}`, tarifsName),
    download(`serviceMembers/${compName}`, compName),
  ]);
  const tarifs = XLSX.read(tarifsBuf, { type: "buffer", cellDates: true });
  const comp = XLSX.read(unzipSingle(compZip, ".xlsx"), { type: "buffer", cellDates: true });

  // Services
  const d = sheetTable(tarifs, "Détail tarifaire", tarifsName);
  const dc = {
    dpt: d.col("DPT du siège"), collId: d.col("Id SISPEA de la collectivité"), collName: d.col("Nom collectivité"),
    collType: d.col("Type collectivité"), sid: d.col("Id SISPEA de l'entité de gestion"),
    sname: d.col("Nom de l'entité de gestion"), mode: d.col("Mode de gestion"), pop: d.col("Pop de l'entité de gestion"),
    statut: d.col("Statut"), price: d.col(p.priceCol), vp177: d.col("VP.177"), vp178: d.col("VP.178"),
    vp179: d.col("VP.179"), vp190: d.col("VP.190"), vp191: d.col("VP.191"), vp213: d.col("VP.213"),
  };
  const services = new Map<number, Service>();
  for (const r of d.rows) {
    const sid = parseSispeaId(r[dc.sid]);
    if (sid === null) continue;
    const price = parsePrice(r[dc.price]);
    services.set(sid, {
      year: YEAR, competence, service_id: sid,
      collectivity_id: parseSispeaId(r[dc.collId]), collectivity_name: text(r[dc.collName]),
      collectivity_type: text(r[dc.collType]), service_name: text(r[dc.sname]), dept_code: dept(r[dc.dpt]),
      management_mode: text(r[dc.mode]), operator_status: null, operator_name: null,
      management_start: null, management_end: null, population: int(r[dc.pop]),
      price_raw: price.raw, price_ttc_m3: price.price, price_anomaly: price.anomaly,
      bill_120_operator_ht: num(r[dc.vp177]), bill_120_collectivity_ht: num(r[dc.vp178]), bill_120_taxes: num(r[dc.vp179]),
      fixed_part_operator_ht: num(r[dc.vp190]), fixed_part_collectivity_ht: num(r[dc.vp191]), vat_rate: num(r[dc.vp213]),
      data_status: text(r[dc.statut]),
    });
  }

  // Zones tarifaires : prix par commune × service
  const z = sheetTable(tarifs, "Zones tarifaires", tarifsName);
  const zc = {
    insee: z.col("Code INSEE de la commune adhérente"), name: z.col("Nom de la commune adhérente"),
    pop: z.col("Population de la commune"), adh: z.col("Type d'adhésion"),
    sid: z.col("Identifiant SISPEA de l'entité de gestion"), zone1: z.col("Zone tarifaire 1"),
  };
  const zones = new Map<string, Row>();
  let zoneRowsWithoutInsee = 0;
  for (const r of z.rows) {
    const insee = normalizeInsee(r[zc.insee]);
    const sid = parseSispeaId(r[zc.sid]);
    if (!insee || sid === null) { zoneRowsWithoutInsee++; continue; }
    zones.set(`${insee}|${sid}`, r);
  }
  const zoneList = (r: Row) => {
    const out: { label: string | null; price: number | null }[] = [];
    for (let k = 0; k < 5; k++) {
      const label = text(r[zc.zone1 + 2 * k]);
      const price = num(r[zc.zone1 + 2 * k + 1]);
      if (label !== null || price !== null) out.push({ label, price });
    }
    return out;
  };

  // Composition communale : liens, opérateur, communes
  const c = sheetTable(comp, "Adhérents", compName);
  const cc = {
    insee: c.col("Code INSEE de la commune adhérente"), name: c.col("Nom de la commune adhérente"),
    sector: c.col("Secteur desservi"), pop: c.col("Population de la commune"), adh: c.col("Type d'adhésion"),
    collName: c.col("Nom de la collectivité de l'entité de gestion"),
    collId: c.col("Identifiant SISPEA de la collectivité de l'entité de gestion"), collType: c.col("Type de collectivité"),
    dptSiege: c.col("DPT du siège"), sname: c.col("Nom de l'entité de gestion"),
    sid: c.col("Identifiant SISPEA de l'entité de gestion"), mode: c.col("Type du mode de gestion"),
    opStatus: c.col("Statut de l'opérateur"), opName: c.col("Nom de l'opérateur"),
    start: c.col("Date de début du mode de gestion"), end: c.col("Date de fin du mode de gestion"),
    statut: c.col("Statut des données"), missions: p.missions.map((m) => c.col(m)),
  };
  const links = new Map<string, Link>();
  const communes = new Map<string, { name: string; population: number | null }>();
  let compRowsWithoutInsee = 0;
  let servicesOnlyInComposition = 0;
  for (const r of c.rows) {
    const insee = normalizeInsee(r[cc.insee]);
    const sid = parseSispeaId(r[cc.sid]);
    if (!insee || sid === null) { compRowsWithoutInsee++; continue; }
    let svc = services.get(sid);
    if (!svc) {
      servicesOnlyInComposition++;
      svc = {
        year: YEAR, competence, service_id: sid, collectivity_id: parseSispeaId(r[cc.collId]),
        collectivity_name: text(r[cc.collName]), collectivity_type: text(r[cc.collType]), service_name: text(r[cc.sname]),
        dept_code: dept(r[cc.dptSiege]), management_mode: null, operator_status: null, operator_name: null,
        management_start: null, management_end: null, population: null, price_raw: null, price_ttc_m3: null,
        price_anomaly: null, bill_120_operator_ht: null, bill_120_collectivity_ht: null, bill_120_taxes: null,
        fixed_part_operator_ht: null, fixed_part_collectivity_ht: null, vat_rate: null, data_status: text(r[cc.statut]),
      };
      services.set(sid, svc);
    }
    svc.management_mode ??= text(r[cc.mode]);
    svc.operator_status ??= text(r[cc.opStatus]);
    svc.operator_name ??= text(r[cc.opName]);
    svc.management_start ??= isoDate(r[cc.start]);
    svc.management_end ??= isoDate(r[cc.end]);

    const key = `${insee}|${sid}`;
    const zr = zones.get(key);
    const zl = zr ? zoneList(zr) : [];
    const price = parsePrice(zl[0]?.price ?? null);
    links.set(key, {
      year: YEAR, competence, insee_code: insee, service_id: sid, adhesion_type: text(r[cc.adh]),
      sector: text(r[cc.sector]), missions: p.missions.filter((_, k) => text(r[cc.missions[k]]) === "Oui"),
      zones: zl, price_raw: price.raw, price_ttc_m3: price.price, price_anomaly: price.anomaly,
    });
    const name = text(r[cc.name]);
    if (name && !communes.has(insee)) communes.set(insee, { name, population: int(r[cc.pop]) });
  }
  // Lignes tarifaires absentes de la composition : conservées telles quelles.
  let zoneLinksOutsideComposition = 0;
  for (const [key, zr] of zones) {
    if (links.has(key)) continue;
    const [insee, sidStr] = key.split("|");
    const sid = Number(sidStr);
    if (!services.has(sid)) continue;
    zoneLinksOutsideComposition++;
    const zl = zoneList(zr);
    const price = parsePrice(zl[0]?.price ?? null);
    links.set(key, {
      year: YEAR, competence, insee_code: insee, service_id: sid, adhesion_type: text(zr[zc.adh]), sector: null,
      missions: [], zones: zl, price_raw: price.raw, price_ttc_m3: price.price, price_anomaly: price.anomaly,
    });
    const name = text(zr[zc.name]);
    if (name && !communes.has(insee)) communes.set(insee, { name, population: int(zr[zc.pop]) });
  }

  return {
    competence, services: [...services.values()], links: [...links.values()], communes,
    files: [
      { source_file: tarifsName, dataset_date: datasetDate(tarifs), rows_count: d.rows.length + z.rows.length },
      { source_file: compName, dataset_date: datasetDate(comp), rows_count: c.rows.length },
    ],
    notes: { zoneRowsWithoutInsee, compRowsWithoutInsee, servicesOnlyInComposition, zoneLinksOutsideComposition },
  };
}

// ---------- Géographie (geo.api.gouv.fr, Licence Ouverte) ----------
interface GeoCommune { code: string; codesPostaux?: string[]; centre?: { coordinates?: [number, number] }; codeRegion?: string }
async function loadGeo(): Promise<Map<string, GeoCommune> | null> {
  try {
    const res = await fetch(GEO_URL, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(90_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = (await res.json()) as GeoCommune[];
    if (!Array.isArray(list) || list.length < 30_000) throw new Error(`réponse incomplète (${list?.length})`);
    return new Map(list.map((g) => [g.code, g]));
  } catch (e) {
    console.warn(`geo.api.gouv.fr inaccessible (${(e as Error).message}) : codes postaux, coordonnées et région laissés vides.`);
    return null;
  }
}

// ---------- Envoi ----------
const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const ENDPOINT = `${SUPABASE_URL}/functions/v1/admin-import-sispea`;
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

function authHeaders(body: string): Record<string, string> {
  const bearer = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SISPEA_ADMIN_JWT;
  if (bearer) return { Authorization: `Bearer ${bearer}` };
  const keyFile = process.env.SISPEA_SIGNING_KEY_FILE;
  if (keyFile) {
    const ts = String(Date.now());
    const signature = sign(null, Buffer.from(`${ts}.${body}`), createPrivateKey(readFileSync(keyFile))).toString("base64");
    return { "x-sispea-ts": ts, "x-sispea-signature": signature };
  }
  throw new Error("Aucun identifiant serveur : définir SUPABASE_SERVICE_ROLE_KEY ou SISPEA_ADMIN_JWT dans l'environnement.");
}

async function post(payload: unknown): Promise<any> {
  const body = JSON.stringify(payload);
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(PUBLISHABLE ? { apikey: PUBLISHABLE } : {}), ...authHeaders(body) },
        body,
        signal: AbortSignal.timeout(120_000),
      });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.ok) return out;
      const msg = `HTTP ${res.status} ${JSON.stringify(out).slice(0, 400)}`;
      if (res.status < 500 && res.status !== 429) throw Object.assign(new Error(msg), { fatal: true });
      throw new Error(msg);
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal || attempt >= 4) throw e;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

async function upsertAll(table: string, importId: string, rows: unknown[]) {
  for (let i = 0; i < rows.length; i += BATCH) {
    await post({ op: "upsert", table, import_id: importId, rows: rows.slice(i, i + BATCH) });
    if ((i / BATCH) % 20 === 0) console.log(`  ${table} : ${Math.min(i + BATCH, rows.length)}/${rows.length}`);
  }
}

// ---------- Programme ----------
const between = (label: string, n: number, min: number, max: number) => {
  if (n < min || n > max) throw new Error(`Contrôle : ${label} = ${n}, attendu entre ${min} et ${max}. Import arrêté.`);
};

async function main() {
  console.log(`SISPEA ${YEAR} — lecture des fichiers (${CACHE})`);
  const aep = await loadCompetence("AEP");
  const ac = await loadCompetence("AC");
  for (const c of [aep, ac]) {
    between(`services ${c.competence}`, c.services.length, 5_000, 20_000);
    between(`liens ${c.competence}`, c.links.length, 15_000, 80_000);
  }

  const geo = await loadGeo();
  const names = new Map([...ac.communes, ...aep.communes]);
  between("communes", names.size, 25_000, 40_000);
  const unmatched: string[] = [];
  const communes: Commune[] = [...names].map(([insee, c]) => {
    const g = geo?.get(insee);
    if (geo && !g) unmatched.push(insee);
    const coords = g?.centre?.coordinates;
    return {
      year: YEAR, insee_code: insee, name: c.name, name_search: nameSearch(c.name), dept_code: deptFromInsee(insee),
      region_code: g?.codeRegion ?? null, population: c.population, postal_codes: g?.codesPostaux ?? [],
      latitude: coords ? coords[1] : null, longitude: coords ? coords[0] : null, geo_matched: Boolean(g),
    };
  });

  const count = <T,>(rows: T[], f: (r: T) => boolean) => rows.filter(f).length;
  const stats = (c: typeof aep) => ({
    services: c.services.length,
    services_prix_renseigne: count(c.services, (s) => s.price_ttc_m3 !== null),
    services_prix_zero: count(c.services, (s) => s.price_anomaly === "zero"),
    services_prix_sup_10: count(c.services, (s) => s.price_anomaly === "above_10"),
    services_avec_operateur: count(c.services, (s) => s.operator_name !== null),
    liens: c.links.length,
    liens_avec_prix: count(c.links, (l) => l.price_ttc_m3 !== null),
    liens_prix_zero: count(c.links, (l) => l.price_anomaly === "zero"),
    liens_prix_sup_10: count(c.links, (l) => l.price_anomaly === "above_10"),
    communes: c.communes.size,
    ...c.notes,
  });
  const summary = {
    year: YEAR,
    AEP: stats(aep),
    AC: stats(ac),
    communes: communes.length,
    geo_disponible: Boolean(geo),
    communes_geo_appariees: count(communes, (c) => c.geo_matched),
    insee_non_apparies: unmatched.length,
    insee_non_apparies_exemples: unmatched.slice(0, 40),
  };
  console.log(JSON.stringify(summary, null, 2));
  if (DRY_RUN) return;

  const importId = randomUUID();
  console.log(`Envoi — import ${importId}`);
  await upsertAll("tap_water_services", importId, [...aep.services, ...ac.services]);
  await upsertAll("tap_water_commune_services", importId, [...aep.links, ...ac.links]);
  await upsertAll("tap_water_communes", importId, communes);
  const done = await post({
    op: "finalize", year: YEAR, import_id: importId, files: [...aep.files, ...ac.files],
    details: { ...summary, insee_non_apparies_exemples: undefined, checksum: createHash("sha256").update(JSON.stringify(summary)).digest("hex") },
  });
  console.log("Terminé :", JSON.stringify(done.finalize));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
