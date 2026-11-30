// Import categories mirror supabase/functions/admin-import-osm-water-points/categories.ts.
// Order is the recommended import order: potable points first, water bodies last.
export const OSM_IMPORT_CATEGORIES = [
  { id: 'potables', label: 'Fontaines d’eau potable', grid: 16 },
  { id: 'robinets_campingcar', label: 'Robinets et points camping-car', grid: 16 },
  { id: 'sources_puits', label: 'Sources et puits', grid: 16 },
  { id: 'fontaines', label: 'Fontaines non potables et abreuvoirs', grid: 16 },
  { id: 'plans_eau', label: 'Plans d’eau (lacs, étangs, réservoirs)', grid: 32 },
] as const;
export type OsmImportCategory = typeof OSM_IMPORT_CATEGORIES[number]['id'];
export const OSM_IMPORT_GRID = 16;
export const osmCategoryGrid = (category: OsmImportCategory) =>
  OSM_IMPORT_CATEGORIES.find((c) => c.id === category)?.grid ?? OSM_IMPORT_GRID;
export const osmImportStorageKey = (category: OsmImportCategory) => `infoeau-osm-import-v3-${category}`;
export interface OsmImportProgress {
  completed: number[];
  failed: Record<string, string>;
  created: number;
  updated: number;
  received: number;
  requests: number;
  requestSuccesses: number;
  autoResume: boolean;
  currentTile: number | null;
  retryAt: number | null;
}
export const newOsmImportProgress = (): OsmImportProgress => ({ completed: [], failed: {}, created: 0, updated: 0, received: 0, requests: 0, requestSuccesses: 0, autoResume: false, currentTile: null, retryAt: null });
export const remainingOsmTiles = (progress: OsmImportProgress, grid = OSM_IMPORT_GRID) => Array.from({ length: grid ** 2 }, (_, tile) => tile).filter(tile => !progress.completed.includes(tile));
export const osmRetryDelay = (attempt: number, retryAfterMs = 0) => Math.max(2000 * 2 ** attempt, Number.isFinite(retryAfterMs) ? retryAfterMs : 0);
export function osmTileStatus(progress: OsmImportProgress, tile: number) {
  if (progress.completed.includes(tile)) return 'completed';
  if (progress.currentTile === tile) return 'running';
  return progress.failed[String(tile)] ? 'failed' : 'pending';
}
export function readOsmImportProgress(category: OsmImportCategory = 'potables'): OsmImportProgress {
  const grid = osmCategoryGrid(category);
  try {
    const value = JSON.parse(localStorage.getItem(osmImportStorageKey(category)) || 'null');
    if (value && Array.isArray(value.completed) && value.completed.every((n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) < grid ** 2) && value.failed && typeof value.failed === 'object' && ['created', 'updated', 'received', 'requests', 'requestSuccesses'].every(k => Number.isFinite(value[k]) && value[k] >= 0)) return { ...newOsmImportProgress(), ...value, completed: [...new Set<number>(value.completed)], currentTile: null, autoResume: value.autoResume === true, retryAt: Number.isFinite(value.retryAt) ? value.retryAt : null };
  } catch { /* Missing/corrupt progress starts a new import, never authorizes it. */ }
  return newOsmImportProgress();
}
export const readAllOsmImportProgress = () =>
  Object.fromEntries(OSM_IMPORT_CATEGORIES.map((c) => [c.id, readOsmImportProgress(c.id)])) as Record<OsmImportCategory, OsmImportProgress>;
