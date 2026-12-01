import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { fetchOverpass, parseOverpass, ImportError, httpImportError, OVERPASS_URLS, OVERPASS_USER_AGENT, overpassUrlsForAttempt } from './overpass.ts';
import { buildCategoryQuery, OSM_CATEGORIES } from './categories.ts';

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
Deno.test('Potable queries use 32 grid rows and allow Overpass 20 seconds', () => {
  assertEquals(OSM_CATEGORIES.potables.grid, 32);
  assertEquals(buildCategoryQuery('potables', 1, 2, 3, 4).startsWith('[out:json][timeout:20];'), true);
});
Deno.test('Server order rotates with the attempt and cycles through all endpoints', () => {
  assertEquals(overpassUrlsForAttempt(0), [...OVERPASS_URLS]);
  assertEquals(overpassUrlsForAttempt(1), [OVERPASS_URLS[1], OVERPASS_URLS[2], OVERPASS_URLS[0]]);
  assertEquals(overpassUrlsForAttempt(2), [OVERPASS_URLS[2], OVERPASS_URLS[0], OVERPASS_URLS[1]]);
  assertEquals(overpassUrlsForAttempt(3), [...OVERPASS_URLS]);
});
Deno.test('Overpass requests use a URL-encoded POST body and the exact User-Agent', async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const result = await fetchOverpass('[out:json];node(1);out;', 0, async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ elements: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  assertEquals(result, []);
  assertEquals(calls.length, 1);
  assertEquals(calls[0].url, OVERPASS_URLS[0]);
  assertEquals(calls[0].init?.method, 'POST');
  const headers = new Headers(calls[0].init?.headers);
  assertEquals(headers.get('Content-Type'), 'application/x-www-form-urlencoded');
  assertEquals(headers.get('User-Agent'), OVERPASS_USER_AGENT);
  assertEquals(OVERPASS_USER_AGENT, 'infoeau.fr water-points import/1.1 (+https://infoeau.fr)');
  const body = calls[0].init?.body;
  assertEquals(body instanceof URLSearchParams, true);
  assertEquals((body as URLSearchParams).get('data'), '[out:json];node(1);out;');
});
Deno.test('A failed server falls through to the next server within the same tile', async () => {
  const urls: string[] = [];
  const result = await fetchOverpass('query', 1, async (input) => {
    const url = String(input);
    urls.push(url);
    if (urls.length === 1) return new Response('busy', { status: 503 });
    return new Response(JSON.stringify({ elements: [] }), { status: 200 });
  });
  assertEquals(result, []);
  assertEquals(urls, [OVERPASS_URLS[1], OVERPASS_URLS[2]]);
});
