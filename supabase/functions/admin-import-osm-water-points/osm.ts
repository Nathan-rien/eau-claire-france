export type OsmElementType = 'node' | 'way' | 'relation';
export interface OsmNode {
  id: number;
  lat: number;
  lon: number;
  osmType?: OsmElementType;
  tags?: Record<string, string>;
}

export type Potabilite = 'non_verifie' | 'declare_potable' | 'declare_non_potable';
const WATER_BODY_TYPES = new Set(['lac', 'etang', 'reservoir', 'autre_plan_eau']);

const declared = (tags: Record<string, string>): Potabilite =>
  tags.drinking_water === 'yes' ? 'declare_potable' : tags.drinking_water === 'no' ? 'declare_non_potable' : 'non_verifie';

/** Classifies OSM tags into a Zone d'Eau type. Water bodies are never potable. */
export function classifyOsm(tags: Record<string, string> = {}): { type: string; statut_potabilite: Potabilite } | null {
  if (tags.natural === 'water' || tags.landuse === 'reservoir') {
    const w = tags.water;
    const type = w === 'lake' ? 'lac' : w === 'pond' ? 'etang' : (w === 'reservoir' || w === 'basin' || tags.landuse === 'reservoir') ? 'reservoir' : 'autre_plan_eau';
    return { type, statut_potabilite: 'declare_non_potable' };
  }
  if (tags.amenity === 'drinking_water') return { type: 'fontaine_publique', statut_potabilite: declared(tags) };
  if (tags.man_made === 'water_tap') return { type: 'robinet', statut_potabilite: declared(tags) };
  if (tags.amenity === 'water_point') return { type: 'point_eau_campingcar', statut_potabilite: declared(tags) };
  if (tags.natural === 'spring') return { type: 'source', statut_potabilite: declared(tags) };
  if (tags.man_made === 'water_well') return { type: 'puits', statut_potabilite: declared(tags) };
  if (tags.amenity === 'fountain') {
    return tags.drinking_water === 'yes'
      ? { type: 'fontaine_publique', statut_potabilite: 'declare_potable' }
      : { type: 'fontaine_decorative', statut_potabilite: 'declare_non_potable' };
  }
  if (tags.amenity === 'watering_place') return { type: 'autre', statut_potabilite: 'declare_non_potable' };
  return null;
}

export const isWaterBodyType = (type: string) => WATER_BODY_TYPES.has(type);

export function osmWaterPoint(el: OsmNode) {
  const tags = el.tags || {};
  const cls = classifyOsm(tags) ?? { type: 'fontaine_publique', statut_potabilite: declared(tags) };
  const description = [
    tags.name,
    tags.description,
    [tags['addr:housenumber'], tags['addr:street'], tags['addr:postcode'], tags['addr:city']].filter(Boolean).join(' '),
    tags.operator ? `Gestionnaire : ${tags.operator}` : null,
    tags.fee === 'no' ? 'Gratuit' : tags.fee === 'yes' ? 'Payant' : null,
    tags.bottle === 'yes' ? 'Remplissage de bouteille indiqué' : null,
  ].filter(Boolean).join(' · ').slice(0, 1000) || null;
  const accessibilite = [
    tags.opening_hours ? `Horaires : ${tags.opening_hours}` : null,
    tags.wheelchair === 'yes' ? 'Accessible en fauteuil roulant (déclaré)' : tags.wheelchair === 'no' ? 'Non accessible en fauteuil roulant (déclaré)' : tags.wheelchair === 'limited' ? 'Accessibilité fauteuil limitée' : null,
    tags.access ? `Accès : ${tags.access}` : null,
    tags.indoor === 'yes' ? 'En intérieur' : tags.indoor === 'no' ? 'En extérieur' : null,
    tags.seasonal === 'yes' ? 'Service saisonnier' : null,
  ].filter(Boolean).join(' · ').slice(0, 500) || null;
  return {
    // Prefixed by element kind: node, way and relation ids can collide.
    source_ref: `osm:${el.osmType ?? 'node'}/${el.id}`,
    type: cls.type,
    latitude: el.lat,
    longitude: el.lon,
    description,
    accessibilite,
    statut_potabilite: cls.statut_potabilite,
    source_donnee: 'import_osm',
    statut_moderation: 'valide',
    // Import time is not an official inspection or sampling date.
    derniere_verification_at: null,
  };
}
