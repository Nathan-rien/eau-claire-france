// Pure helpers for the Zone d'Eau map: viewport-based loading and aggregation.
import type { WaterPointType } from '@/data/waterPoints';

export interface Bbox { south: number; west: number; north: number; east: number }
export interface MapView { bbox: Bbox; zoom: number }
export interface GridRow { cell_lat: number; cell_lon: number; type: string; n: number }
export interface MapCell { lat: number; lon: number; count: number }

/** Below this zoom the map shows aggregated cells, above it real points. */
export const POINTS_MIN_ZOOM = 9;
export const FRANCE_VIEW: MapView = { bbox: { south: 41, west: -5.5, north: 51.5, east: 10 }, zoom: 4 };

/** Cell size in degrees for the overview: halves at each zoom level. */
export const cellSizeForZoom = (zoom: number) =>
  Math.min(1, Math.max(0.02, 16 / 2 ** Math.floor(zoom)));

/** Expands a bbox to multiples of `step` so small pans reuse cached results. */
export function snapBbox(b: Bbox, step: number): Bbox {
  const r = (v: number) => Math.round(v * 1e6) / 1e6;
  return {
    south: r(Math.max(-90, Math.floor(b.south / step) * step)),
    west: r(Math.max(-180, Math.floor(b.west / step) * step)),
    north: r(Math.min(90, Math.ceil(b.north / step) * step)),
    east: r(Math.min(180, Math.ceil(b.east / step) * step)),
  };
}

/** Merges per-type grid rows into one cell per position, keeping only checked types. */
export function aggregateCells(rows: GridRow[], active: ReadonlySet<string>, cell: number): MapCell[] {
  const byKey = new Map<string, { lat: number; lon: number; count: number }>();
  for (const row of rows) {
    if (!active.has(row.type) || !(row.n > 0)) continue;
    const key = `${Math.floor(row.cell_lat / cell)}:${Math.floor(row.cell_lon / cell)}`;
    const acc = byKey.get(key) ?? { lat: 0, lon: 0, count: 0 };
    acc.lat += row.cell_lat * row.n;
    acc.lon += row.cell_lon * row.n;
    acc.count += Number(row.n);
    byKey.set(key, acc);
  }
  return [...byKey.values()].map((a) => ({ lat: a.lat / a.count, lon: a.lon / a.count, count: a.count }));
}

/** Counts per type from either grid rows or loaded points. */
export function countByType(items: { type: string; n?: number }[]): Partial<Record<WaterPointType, number>> {
  const out: Record<string, number> = {};
  for (const it of items) out[it.type] = (out[it.type] || 0) + Number(it.n ?? 1);
  return out;
}

/** Opens the coordinates in the device's maps app or Google Maps. */
export const directionsUrl = (lat: number, lon: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
