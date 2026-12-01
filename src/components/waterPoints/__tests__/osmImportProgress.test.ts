import { completedTilesForFinerGrid, newOsmImportProgress, nextOsmConsecutiveFailures, readOsmImportProgress, remainingOsmTiles, osmCategoryGrid, osmImportStorageKey, osmRetryDelay, osmTileStatus, shouldPauseOsmImport, OSM_IMPORT_CATEGORIES, OSM_UNAVAILABLE_MESSAGE } from '../osmImportProgress';

describe('OSM remaining sector recovery', () => {
  test('resumption skips processed sectors and retains failed sectors', () => {
    const progress = newOsmImportProgress();
    progress.completed = [0, 1];
    progress.failed = { '2': 'timeout' };
    expect(remainingOsmTiles(progress)).toHaveLength(254);
    expect(remainingOsmTiles(progress).slice(0, 2)).toEqual([2, 3]);
  });
  test('progress distinguishes processed, current, failed and pending sectors', () => {
    const progress = newOsmImportProgress();
    progress.completed = [0];
    progress.currentTile = 1;
    progress.failed = { '1': 'old error', '2': 'timeout' };
    expect([0, 1, 2, 3].map(tile => osmTileStatus(progress, tile))).toEqual(['completed', 'running', 'failed', 'pending']);
  });
  test('automatic retry backs off and honors a longer provider delay', () => {
    expect([0, 1, 2].map(attempt => osmRetryDelay(attempt))).toEqual([2000, 4000, 8000]);
    expect(osmRetryDelay(1, 15000)).toBe(15000);
  });
});
describe('OSM import categories', () => {
  test('water bodies and potable points use a finer grid and resume on their own tiles', () => {
    const progress = newOsmImportProgress();
    progress.completed = [0];
    expect(remainingOsmTiles(progress, osmCategoryGrid('plans_eau'))).toHaveLength(1023);
    expect(remainingOsmTiles(progress, osmCategoryGrid('potables'))).toHaveLength(1023);
    expect(OSM_IMPORT_CATEGORIES[0].id).toBe('potables');
    expect(OSM_IMPORT_CATEGORIES[OSM_IMPORT_CATEGORIES.length - 1].id).toBe('plans_eau');
  });
  test('the versioned potable key preserves completed areas from the 16 by 16 grid', () => {
    expect(osmImportStorageKey('potables')).toBe('infoeau-osm-import-v4-potables');
    expect(osmImportStorageKey('sources_puits')).toBe('infoeau-osm-import-v3-sources_puits');
    expect(completedTilesForFinerGrid([0, 17])).toEqual([0, 1, 32, 33, 66, 67, 98, 99]);
  });
  test('stored potable progress is resumed on the matching finer tiles', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const legacy = { ...newOsmImportProgress(), completed: [0, 17], failed: { '2': 'timeout' }, created: 12, autoResume: true };
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (key: string) => key === 'infoeau-osm-import-v3-potables' ? JSON.stringify(legacy) : null },
    });
    try {
      const restored = readOsmImportProgress('potables');
      expect(restored.completed).toEqual([0, 1, 32, 33, 66, 67, 98, 99]);
      expect(restored.created).toBe(12);
      expect(restored.autoResume).toBe(true);
      expect(restored.failed).toEqual({});
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});
describe('OSM unavailable pause', () => {
  test('pauses only after five consecutive zones fail with timeout or network errors', () => {
    let failures = 0;
    for (let zone = 0; zone < 4; zone++) failures = nextOsmConsecutiveFailures(failures, false, zone % 2 ? 'network' : 'timeout');
    expect(failures).toBe(4);
    expect(shouldPauseOsmImport(failures)).toBe(false);
    failures = nextOsmConsecutiveFailures(failures, false, 'network');
    expect(shouldPauseOsmImport(failures)).toBe(true);
    expect(OSM_UNAVAILABLE_MESSAGE).toBe('OpenStreetMap ne répond pas, réessayez plus tard');
  });
  test('a success or a non-connectivity failure resets the consecutive count', () => {
    expect(nextOsmConsecutiveFailures(4, true)).toBe(0);
    expect(nextOsmConsecutiveFailures(4, false, 'database')).toBe(0);
    expect(nextOsmConsecutiveFailures(4, false, 'HTTP 429')).toBe(0);
  });
});
