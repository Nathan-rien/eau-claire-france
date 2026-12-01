// Import categories mirror supabase/functions/admin-import-osm-water-points/categories.ts.
// Order is the recommended import order: potable points first, water bodies last.
export const OSM_IMPORT_CATEGORIES = [
  { id: 'potables', label: 'Fontaines d’eau potable', grid: 32 },
  { id: 'robinets_campingcar', label: 'Robinets et points camping-car', grid: 16 },
  { id: 'sources_puits', label: 'Sources et puits', grid: 16 },
  { id: 'fontaines', label: 'Fontaines non potables et abreuvoirs', grid: 16 },
  { id: 'plans_eau', label: 'Plans d’eau (lacs, étangs, réservoirs)', grid: 32 },
] as const;
export type OsmImportCategory = typeof OSM_IMPORT_CATEGORIES[number]['id'];
export const OSM_IMPORT_GRID = 16;
export const osmCategoryGrid = (category: OsmImportCategory) =>
  OSM_IMPORT_CATEGORIES.find((c) => c.id === category)?.grid ?? OSM_IMPORT_GRID;
// The potable grid doubled: a new key prevents old tile numbers from meaning new areas.
export const osmImportStorageKey = (category: OsmImportCategory) =>
  `infoeau-osm-import-${category === 'potables' ? 'v4' : 'v3'}-${category}`;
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
  pauseReason: string | null;
}
export const newOsmImportProgress = (): OsmImportProgress => ({ completed: [], failed: {}, created: 0, updated: 0, received: 0, requests: 0, requestSuccesses: 0, autoResume: false, currentTile: null, retryAt: null, pauseReason: null });
export const remainingOsmTiles = (progress: OsmImportProgress, grid = OSM_IMPORT_GRID) => Array.from({ length: grid ** 2 }, (_, tile) => tile).filter(tile => !progress.completed.includes(tile));
export const osmRetryDelay = (attempt: number, retryAfterMs = 0) => Math.max(2000 * 2 ** attempt, Number.isFinite(retryAfterMs) ? retryAfterMs : 0);
export const OSM_UNAVAILABLE_MESSAGE = 'OpenStreetMap ne répond pas, réessayez plus tard';
export const isOsmConnectivityFailure = (errorCode: unknown) => errorCode === 'timeout' || errorCode === 'network';
export const nextOsmConsecutiveFailures = (count: number, succeeded: boolean, errorCode?: unknown) =>
  succeeded || !isOsmConnectivityFailure(errorCode) ? 0 : count + 1;
export const shouldPauseOsmImport = (consecutiveFailures: number) => consecutiveFailures >= 5;
export function osmTileStatus(progress: OsmImportProgress, tile: number) {
  if (progress.completed.includes(tile)) return 'completed';
  if (progress.currentTile === tile) return 'running';
  return progress.failed[String(tile)] ? 'failed' : 'pending';
}

const isStoredProgress = (value: unknown, grid: number): value is OsmImportProgress => {
  if (!value || typeof value !== 'object') return false;
  const progress = value as Partial<OsmImportProgress>;
  return Array.isArray(progress.completed)
    && progress.completed.every((n) => Number.isInteger(n) && Number(n) >= 0 && Number(n) < grid ** 2)
    && !!progress.failed && typeof progress.failed === 'object'
    && (['created', 'updated', 'received', 'requests', 'requestSuccesses'] as const).every(k => Number.isFinite(progress[k]) && Number(progress[k]) >= 0);
};

// Each completed 16×16 tile covers exactly four tiles in the new 32×32 grid.
export function completedTilesForFinerGrid(completed: number[], fromGrid = 16) {
  const toGrid = fromGrid * 2;
  return completed.flatMap((tile) => {
    const row = Math.floor(tile / fromGrid) * 2;
    const column = (tile % fromGrid) * 2;
    return [row * toGrid + column, row * toGrid + column + 1, (row + 1) * toGrid + column, (row + 1) * toGrid + column + 1];
  });
}

export function readOsmImportProgress(category: OsmImportCategory = 'potables'): OsmImportProgress {
  const grid = osmCategoryGrid(category);
  try {
    let value: unknown = JSON.parse(localStorage.getItem(osmImportStorageKey(category)) || 'null');
    if (!value && category === 'potables') {
      const legacy: unknown = JSON.parse(localStorage.getItem('infoeau-osm-import-v3-potables') || 'null');
      if (isStoredProgress(legacy, 16)) {
        value = { ...legacy, completed: completedTilesForFinerGrid(legacy.completed), failed: {} };
      }
    }
    if (isStoredProgress(value, grid)) return { ...newOsmImportProgress(), ...value, completed: [...new Set<number>(value.completed)], currentTile: null, autoResume: value.autoResume === true, retryAt: Number.isFinite(value.retryAt) ? value.retryAt : null, pauseReason: typeof value.pauseReason === 'string' ? value.pauseReason : null };
  } catch { /* Missing/corrupt progress starts a new import, never authorizes it. */ }
  return newOsmImportProgress();
}
export const readAllOsmImportProgress = () =>
  Object.fromEntries(OSM_IMPORT_CATEGORIES.map((c) => [c.id, readOsmImportProgress(c.id)])) as Record<OsmImportCategory, OsmImportProgress>;
