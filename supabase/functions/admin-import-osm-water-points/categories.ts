// Import categories, in recommended order: potable points first, water bodies last.
export const OSM_CATEGORIES = {
  potables: { grid: 32, selectors: ['node["amenity"="drinking_water"]'] },
  robinets_campingcar: { grid: 16, selectors: ['node["man_made"="water_tap"]', 'node["amenity"="water_point"]'] },
  sources_puits: { grid: 16, selectors: ['node["natural"="spring"]', 'node["man_made"="water_well"]'] },
  fontaines: { grid: 16, selectors: ['node["amenity"="fountain"]', 'node["amenity"="watering_place"]'] },
  plans_eau: { grid: 32, selectors: ['way["natural"="water"]', 'relation["natural"="water"]', 'way["landuse"="reservoir"]'] },
} as const;
export type OsmCategory = keyof typeof OSM_CATEGORIES;
export const isOsmCategory = (v: unknown): v is OsmCategory => typeof v === 'string' && v in OSM_CATEGORIES;

export function buildCategoryQuery(category: OsmCategory, s: number, w: number, n: number, e: number) {
  const box = `(${s},${w},${n},${e})`;
  const parts = OSM_CATEGORIES[category].selectors.map((sel) => `${sel}${box};`).join('');
  return `[out:json][timeout:20];(${parts});out center tags;`;
}
