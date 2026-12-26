/**
 * Règles pures d'affichage du prix de l'eau du robinet (données SISPEA – OFB).
 * Aucune valeur n'est inventée ni moyennée : une donnée absente reste « non renseignée ».
 */
import { NATIONAL_AVG } from './crisisWaterModel';

export const TAP_WATER_YEAR = 2024;
/** Au-delà de ce prix (€/m³), la valeur est affichée avec une alerte. */
export const PRICE_ALERT_THRESHOLD = 10;
/** Volume de la facture de référence SISPEA (m³ par an). */
export const REFERENCE_VOLUME_M3 = 120;
/** Hypothèse de consommation de l'estimation : moyenne nationale, en litres par personne et par jour. */
export const LITRES_PER_PERSON_PER_DAY = NATIONAL_AVG;
export const PERSONS_MIN = 1;
export const PERSONS_MAX = 10;

/** Chiffres officiels publiés par l'observatoire (jamais recalculés par InfoEau). */
export const FRANCE_OFFICIAL = {
  aep: 2.5,
  ac: 2.39,
  total: 4.89,
  label: 'Rapport national SISPEA, données 2024 (édition de juin 2026)',
  url: 'https://www.services.eaufrance.fr/cms//uploads/Rapport_SISPEA_2024_resume_4f660b597c.pdf',
} as const;

export type Competence = 'AEP' | 'AC';
export type PriceAnomaly = 'zero' | 'above_10' | null;

export interface Tariff {
  serviceId: number;
  /** Libellé de la zone tarifaire, s'il y en a un. */
  label: string | null;
  /** Prix retenu : null si absent ou égal à 0. */
  price: number | null;
  anomaly: PriceAnomaly;
  /**
   * false : aucun tarif usager n'est attendu (service de production ou de transport sans prix).
   * Un tel tarif reste affiché dans le détail mais n'est pas compté comme secteur manquant.
   */
  expected: boolean;
}

/** Mission facturée à l'usager, par compétence : seule elle fait attendre un tarif. */
export const USER_BILLED_MISSION: Record<Competence, string> = { AEP: 'Distribution', AC: 'Collecte' };

export interface LinkPriceInput {
  service_id: number;
  competence: string;
  missions: string[] | null;
  price_ttc_m3: number | null;
  price_anomaly: string | null;
  zones: unknown;
}

const toNumber = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Prix à 0 : « non renseigné ». Prix > 10 €/m³ : conservé avec alerte. */
export const classifyPrice = (raw: unknown): { price: number | null; anomaly: PriceAnomaly } => {
  const n = toNumber(raw);
  if (n === null) return { price: null, anomaly: null };
  if (n === 0) return { price: null, anomaly: 'zero' };
  if (n > PRICE_ALERT_THRESHOLD) return { price: n, anomaly: 'above_10' };
  return { price: n, anomaly: null };
};

/**
 * Lien dont les missions sont connues et ne comprennent pas celle facturée à l'usager
 * (eau potable : Distribution ; assainissement : Collecte). Missions vides : on ne sait pas, donc false.
 */
export const hasNoUserBilledMission = (link: Pick<LinkPriceInput, 'competence' | 'missions'>): boolean => {
  const missions = link.missions ?? [];
  const billed = USER_BILLED_MISSION[link.competence as Competence];
  return missions.length > 0 && billed !== undefined && !missions.includes(billed);
};

/**
 * Un lien commune × service porte un tarif par zone tarifaire ; sans zone, un seul tarif (éventuellement vide).
 * Un lien sans aucun prix et sans mission facturée à l'usager n'est pas attendu ; un lien avec prix compte toujours.
 */
export const tariffsOfLink = (link: LinkPriceInput): Tariff[] => {
  const zones = Array.isArray(link.zones) ? (link.zones as Array<{ label?: unknown; price?: unknown }>) : [];
  let tariffs: Array<Omit<Tariff, 'expected'>>;
  if (zones.length === 0) {
    const c = classifyPrice(link.price_ttc_m3);
    const anomaly = c.anomaly ?? (link.price_anomaly === 'zero' ? 'zero' : null);
    tariffs = [{ serviceId: link.service_id, label: null, price: c.price, anomaly }];
  } else {
    tariffs = zones.map((z) => {
      const c = classifyPrice(z?.price);
      const label = typeof z?.label === 'string' && z.label.trim() ? z.label.trim() : null;
      return { serviceId: link.service_id, label, price: c.price, anomaly: c.anomaly };
    });
  }
  const expected = tariffs.some((t) => t.price !== null) || !hasNoUserBilledMission(link);
  return tariffs.map((t) => ({ ...t, expected }));
};

export type SideStatus = 'absent' | 'unknown' | 'single' | 'range';

export interface SideSummary {
  /** absent : aucun service ; unknown : services sans aucun prix ; single : un seul tarif ; range : plusieurs tarifs. */
  status: SideStatus;
  min: number | null;
  max: number | null;
  tariffCount: number;
  missingCount: number;
  /** Au moins un tarif renseigné et au moins un service ou secteur sans prix. */
  partial: boolean;
  /** Au moins un prix supérieur à 10 €/m³. */
  hasAlert: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const summarizeSide = (all: Tariff[]): SideSummary => {
  // Les tarifs non attendus (production, transport) sont ignorés du décompte ; ils restent des services de la commune.
  const tariffs = all.filter((t) => t.expected);
  const priced = tariffs.map((t) => t.price).filter((p): p is number => p !== null);
  const missingCount = tariffs.length - priced.length;
  const hasAlert = tariffs.some((t) => t.anomaly === 'above_10');
  if (all.length === 0) return { status: 'absent', min: null, max: null, tariffCount: 0, missingCount: 0, partial: false, hasAlert };
  if (priced.length === 0) return { status: 'unknown', min: null, max: null, tariffCount: tariffs.length, missingCount, partial: false, hasAlert };
  const distinct = new Set(priced.map((p) => p.toFixed(4)));
  return {
    status: distinct.size === 1 ? 'single' : 'range',
    min: Math.min(...priced),
    max: Math.max(...priced),
    tariffCount: tariffs.length,
    missingCount,
    partial: missingCount > 0,
    hasAlert,
  };
};

/**
 * unique : tous les services et secteurs ont un prix, tarif unique de chaque côté.
 * partial : un tarif de chaque côté, mais certains secteurs ne sont pas renseignés (jamais présenté comme unique).
 * multiple : plusieurs tarifs d'un côté au moins (aucune somme, aucune moyenne).
 */
export type TotalKind = 'unique' | 'partial' | 'multiple' | 'no_ac' | 'no_aep';

export interface TotalSummary {
  kind: TotalKind;
  value: number | null;
  hasAlert: boolean;
}

export const summarizeTotal = (aep: SideSummary, ac: SideSummary): TotalSummary => {
  const hasAlert = aep.hasAlert || ac.hasAlert;
  if (aep.status === 'absent' || aep.status === 'unknown') return { kind: 'no_aep', value: null, hasAlert };
  if (ac.status === 'absent' || ac.status === 'unknown') return { kind: 'no_ac', value: null, hasAlert };
  if (aep.status === 'range' || ac.status === 'range') return { kind: 'multiple', value: null, hasAlert };
  const value = round2((aep.min as number) + (ac.min as number));
  return { kind: aep.partial || ac.partial ? 'partial' : 'unique', value, hasAlert };
};

export const clampPersons = (n: number): number => {
  if (!Number.isFinite(n)) return PERSONS_MIN;
  return Math.min(PERSONS_MAX, Math.max(PERSONS_MIN, Math.round(n)));
};

/** Volume annuel estimé (m³) : personnes × 145 L/jour × 365 jours. */
export const annualVolumeM3 = (persons: number): number =>
  Math.round((clampPersons(persons) * LITRES_PER_PERSON_PER_DAY * 365) / 1000 * 10) / 10;

/** Facture annuelle estimée, arrondie à l'euro. */
export const annualBill = (pricePerM3: number, volumeM3: number): number => Math.round(pricePerM3 * volumeM3);

/** Facture de référence SISPEA : prix au m³ × 120 m³. */
export const referenceBill = (pricePerM3: number): number => annualBill(pricePerM3, REFERENCE_VOLUME_M3);

export type EstimationScope = 'total' | 'aep_only';
export type EstimationBasis =
  | { ok: true; price: number; scope: EstimationScope; partial: boolean }
  | { ok: false; reason: 'multiple' | 'alert' | 'unknown' };

/** Prix servant à l'estimation : total s'il existe, eau potable seule sans assainissement, sinon aucune estimation. */
export const estimationBasis = (aep: SideSummary, ac: SideSummary, total: TotalSummary): EstimationBasis => {
  if (total.hasAlert) return { ok: false, reason: 'alert' };
  if (total.value !== null) return { ok: true, price: total.value, scope: 'total', partial: total.kind === 'partial' };
  if (total.kind === 'multiple' || aep.status === 'range') return { ok: false, reason: 'multiple' };
  if (total.kind === 'no_ac' && aep.status === 'single' && aep.min !== null) {
    return { ok: true, price: aep.min, scope: 'aep_only', partial: aep.partial };
  }
  return { ok: false, reason: 'unknown' };
};

export interface Comparison {
  delta: number;
  percent: number;
}

/** Écart entre le prix local et une référence ; null si l'une des deux valeurs manque. */
export const compareToReference = (local: number | null, reference: number | null | undefined): Comparison | null => {
  if (local === null || reference === null || reference === undefined || reference <= 0) return null;
  const delta = round2(local - reference);
  return { delta, percent: Math.round(((local - reference) / reference) * 100) };
};

export const formatPrice = (n: number): string =>
  `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export const formatEuros = (n: number): string => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} €`;

/**
 * Touche Entrée : le premier résultat n'est sélectionnable que si la recherche terminée
 * porte sur le texte actuellement saisi (et non sur celui d'avant le délai de saisie).
 */
export const canSelectFirstResult = (typed: string, searched: string, settled: boolean): boolean =>
  settled && typed.trim().length >= 2 && typed.trim() === searched.trim();
