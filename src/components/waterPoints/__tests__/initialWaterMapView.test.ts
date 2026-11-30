import { vi } from 'vitest';
import { initialWaterMapView } from '../WaterPointsMap';

vi.mock('mapbox-gl', () => ({ default: {} }));

describe('Zone d’Eau initial camera', () => {
  test('fits the requested metropolitan France bounds without animation', () => {
    const view = initialWaterMapView(new URL('https://infoeau.fr/zone-eau'), true);
    expect(view.bounds).toEqual([[-5.5, 41], [10, 51.5]]);
    expect(view.fitBoundsOptions?.duration).toBe(0);
  });
  test('uses narrow portrait side padding', () => {
    const view = initialWaterMapView(new URL('https://infoeau.fr/zone-eau'), false);
    expect(view.fitBoundsOptions?.padding).toEqual({ top: 48, bottom: 88, left: 8, right: 8 });
  });
  test('explicit URL center and zoom take priority over France bounds', () => {
    const view = initialWaterMapView(new URL('https://infoeau.fr/zone-eau?center=2.35,48.86&zoom=12'), false);
    expect(view.center).toEqual([2.35, 48.86]);
    expect(view.zoom).toBe(12);
    expect(view.bounds).toBeUndefined();
  });
  test('restores Mapbox zoom/latitude/longitude hashes', () => {
    const view = initialWaterMapView(new URL('https://infoeau.fr/zone-eau#5/46.6/2.3'), true);
    expect(view.center).toEqual([2.3, 46.6]);
    expect(view.zoom).toBe(5);
    expect(view.bounds).toBeUndefined();
  });
  test('invalid URL cameras fall back to France bounds', () => {
    expect(initialWaterMapView(new URL('https://infoeau.fr/zone-eau?lat=999&lon=2&zoom=4'), true).bounds).toEqual([[-5.5, 41], [10, 51.5]]);
  });
});