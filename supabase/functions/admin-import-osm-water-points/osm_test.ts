import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { osmWaterPoint, classifyOsm } from './osm.ts';

Deno.test('Only explicit drinking_water=yes is declared potable', () => {
  assertEquals(osmWaterPoint({ id: 1, lat: 48, lon: 2, tags: { amenity: 'drinking_water', drinking_water: 'yes' } }).statut_potabilite, 'declare_potable');
  assertEquals(osmWaterPoint({ id: 2, lat: 48, lon: 2, tags: { amenity: 'drinking_water' } }).statut_potabilite, 'non_verifie');
});
Deno.test('Explicit drinking_water=no is declared non potable', () => {
  assertEquals(osmWaterPoint({ id: 3, lat: 48, lon: 2, tags: { amenity: 'drinking_water', drinking_water: 'no' } }).statut_potabilite, 'declare_non_potable');
});
Deno.test('Imported elements keep a kind-prefixed reference and never invent an inspection date', () => {
  const point = osmWaterPoint({ id: 42, lat: 48, lon: 2 });
  assertEquals(point.source_ref, 'osm:node/42');
  assertEquals(osmWaterPoint({ id: 42, lat: 48, lon: 2, osmType: 'way', tags: { natural: 'water' } }).source_ref, 'osm:way/42');
  assertEquals(point.derniere_verification_at, null);
  assertEquals(point.description, null);
});
Deno.test('Water bodies are never potable, even when tagged drinking_water=yes', () => {
  assertEquals(classifyOsm({ natural: 'water', water: 'lake', drinking_water: 'yes' }), { type: 'lac', statut_potabilite: 'declare_non_potable' });
  assertEquals(classifyOsm({ natural: 'water', water: 'pond' })?.type, 'etang');
  assertEquals(classifyOsm({ landuse: 'reservoir' })?.type, 'reservoir');
  assertEquals(classifyOsm({ natural: 'water', water: 'river' })?.type, 'autre_plan_eau');
});
Deno.test('A fountain without drinking_water=yes is decorative and non potable', () => {
  assertEquals(classifyOsm({ amenity: 'fountain' }), { type: 'fontaine_decorative', statut_potabilite: 'declare_non_potable' });
  assertEquals(classifyOsm({ amenity: 'fountain', drinking_water: 'yes' }), { type: 'fontaine_publique', statut_potabilite: 'declare_potable' });
});
Deno.test('Taps, motorhome points, springs and wells get their own type and stay unverified by default', () => {
  assertEquals(classifyOsm({ man_made: 'water_tap' }), { type: 'robinet', statut_potabilite: 'non_verifie' });
  assertEquals(classifyOsm({ amenity: 'water_point' })?.type, 'point_eau_campingcar');
  assertEquals(classifyOsm({ natural: 'spring' }), { type: 'source', statut_potabilite: 'non_verifie' });
  assertEquals(classifyOsm({ man_made: 'water_well' }), { type: 'puits', statut_potabilite: 'non_verifie' });
  assertEquals(classifyOsm({ shop: 'bakery' }), null);
});
