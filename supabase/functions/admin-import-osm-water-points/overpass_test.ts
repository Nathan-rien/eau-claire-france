import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { parseOverpass, ImportError, httpImportError } from './overpass.ts';
import { buildCategoryQuery } from './categories.ts';
Deno.test('An HTTP 200 timeout remark is not a successful empty tile', () => {
  assertThrows(() => parseOverpass({ elements: [], remark: 'Query timed out' }), ImportError);
});
Deno.test('An empty valid tile is successful', () => { assertEquals(parseOverpass({ elements: [] }), []); });
Deno.test('Taps are imported, unrelated elements are skipped', () => {
  assertEquals(parseOverpass({ elements: [{ type: 'node', id: 1, lat: 48, lon: 2, tags: { man_made: 'water_tap' } }, { type: 'node', id: 2, lat: 48, lon: 2, tags: { shop: 'x' } }] }).map(p => p.id), [1]);
});
Deno.test('Ways use their centre and keep their element kind', () => {
  const [p] = parseOverpass({ elements: [{ type: 'way', id: 7, center: { lat: 45.5, lon: 6.1 }, tags: { natural: 'water', water: 'lake' } }, { type: 'way', id: 8, tags: { natural: 'water' } }] });
  assertEquals([p.osmType, p.lat, p.lon], ['way', 45.5, 6.1]);
});
Deno.test('Water body queries ask for centres of ways and relations', () => {
  const q = buildCategoryQuery('plans_eau', 1, 2, 3, 4);
  assertEquals(q.includes('relation["natural"="water"](1,2,3,4);') && q.endsWith('out center tags;'), true);
});
Deno.test('Rate limits honor retry-after and database failures are not retried', () => {
  assertEquals(httpImportError(429, '15').retryAfterMs, 15000);
  assertEquals(httpImportError(429, null).code, 'rate_limit');
  assertEquals(new ImportError('db', 'database', false).retryable, false);
});
