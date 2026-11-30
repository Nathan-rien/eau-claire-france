import { aggregateCells, cellSizeForZoom, countByType, snapBbox } from '../zoneEauView';

describe('Zone d\u2019Eau viewport loading', () => {
  test('unchecked types are excluded from map cells', () => {
    const rows = [
      { cell_lat: 48.1, cell_lon: 2.1, type: 'fontaine_publique', n: 3 },
      { cell_lat: 48.2, cell_lon: 2.2, type: 'lac', n: 7 },
    ];
    expect(aggregateCells(rows, new Set(['fontaine_publique']), 0.5)).toEqual([{ lat: 48.1, lon: 2.1, count: 3 }]);
    expect(aggregateCells(rows, new Set(['fontaine_publique', 'lac']), 0.5)[0].count).toBe(10);
  });
  test('cells shrink as the map zooms in, within bounds', () => {
    expect(cellSizeForZoom(4)).toBe(1);
    expect(cellSizeForZoom(6)).toBe(0.25);
    expect(cellSizeForZoom(14)).toBe(0.02);
  });
  test('snapped bounds always contain the visible area', () => {
    const b = { south: 48.13, west: 2.27, north: 48.91, east: 2.61 };
    const s = snapBbox(b, 0.25);
    expect(s.south <= b.south && s.west <= b.west && s.north >= b.north && s.east >= b.east).toBe(true);
  });
  test('counts add grid totals per type', () => {
    expect(countByType([{ type: 'puits', n: 2 }, { type: 'puits', n: 5 }, { type: 'source' }])).toEqual({ puits: 7, source: 1 });
  });
});
