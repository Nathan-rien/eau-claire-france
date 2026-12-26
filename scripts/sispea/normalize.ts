/**
 * Règles pures de normalisation des données SISPEA (prix de l'eau du robinet).
 * Aucune valeur n'est inventée : une donnée absente reste null.
 */

export type PriceAnomaly = "zero" | "above_10" | null;

export interface ParsedPrice {
  /** Valeur telle qu'elle figure dans le fichier source. */
  raw: number | null;
  /** Prix retenu pour l'affichage : null si absent ou égal à 0. */
  price: number | null;
  anomaly: PriceAnomaly;
}

export const PRICE_ALERT_THRESHOLD = 10;

export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", ".").trim());
  return Number.isFinite(n) ? n : null;
};

export const int = (v: unknown): number | null => {
  const n = num(v);
  return n === null ? null : Math.round(n);
};

export const text = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" || s === "-" ? null : s;
};

/** Prix à 0 : « non renseigné » (valeur brute conservée). Prix > 10 €/m³ : conservé avec alerte. */
export const parsePrice = (v: unknown): ParsedPrice => {
  const raw = num(v);
  if (raw === null) return { raw: null, price: null, anomaly: null };
  if (raw === 0) return { raw, price: null, anomaly: "zero" };
  if (raw > PRICE_ALERT_THRESHOLD) return { raw, price: raw, anomaly: "above_10" };
  return { raw, price: raw, anomaly: null };
};

/** Code INSEE sur 5 caractères : « 1001 » → « 01001 », « 2A004 » inchangé. */
export const normalizeInsee = (v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return String(Math.round(v)).padStart(5, "0");
  const s = String(v).trim().toUpperCase().replace(/\.0$/, "");
  if (!/^[0-9AB]{1,5}$/.test(s)) return null;
  return s.padStart(5, "0");
};

/** Département d'un code INSEE : 3 caractères outre-mer (97x), sinon 2 (2A et 2B compris). */
export const deptFromInsee = (insee: string): string =>
  insee.startsWith("97") || insee.startsWith("98") ? insee.slice(0, 3) : insee.slice(0, 2);

/** Identifiant SISPEA : « ServiceId=182498 », « 182498.0 » ou 182498 → 182498. */
export const parseSispeaId = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Math.round(v);
  const m = String(v).match(/(\d+)(?:\.0+)?\s*$/);
  return m ? Number(m[1]) : null;
};

/** Nom en minuscules, sans accents ni ponctuation, pour la recherche. */
export const nameSearch = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Date ISO (AAAA-MM-JJ) à partir d'une date Excel déjà convertie, ou null. */
export const isoDate = (v: unknown): string | null => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  if (typeof v === "string") {
    const m = v.match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : null;
  }
  return null;
};
