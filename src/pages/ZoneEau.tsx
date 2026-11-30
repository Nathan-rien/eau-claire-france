import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, MapPin, Plus, Droplets, SlidersHorizontal } from 'lucide-react';
import Layout from '@/components/Layout';
import SEOHead from '@/components/SEOHead';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { MapLoader } from '@/components/ui/map-loader';
import LazyWaterPointsMap from '@/components/waterPoints/LazyWaterPointsMap';
import WaterPointForm from '@/components/waterPoints/WaterPointForm';
import { supabase } from '@/integrations/supabase/client';
import {
  WaterPoint,
  WaterPointGroup,
  WaterPointType,
  WATER_POINT_GROUPS,
  WATER_POINT_TYPES,
  WATER_POINT_TYPE_META,
  signWaterPointPhotos,
  typesInGroup,
} from '@/data/waterPoints';
import {
  FRANCE_VIEW,
  GridRow,
  MapView,
  POINTS_MIN_ZOOM,
  aggregateCells,
  cellSizeForZoom,
  countByType,
  snapBbox,
} from '@/lib/zoneEauView';

const POINTS_LIMIT = 4000;
type GroupData = { kind: 'grid'; rows: GridRow[] } | { kind: 'points'; points: WaterPoint[] };

async function fetchGroup(group: WaterPointGroup, view: MapView): Promise<GroupData> {
  const overview = view.zoom < POINTS_MIN_ZOOM;
  const b = view.bbox;
  const args = { min_lat: b.south, min_lon: b.west, max_lat: b.north, max_lon: b.east, p_types: typesInGroup(group) };
  if (overview) {
    const { data, error } = await supabase.rpc('water_points_grid', { ...args, cell: cellSizeForZoom(view.zoom) });
    if (error) throw error;
    return { kind: 'grid', rows: (data || []) as GridRow[] };
  }
  const { data, error } = await supabase.rpc('water_points_in_bbox', { ...args, p_limit: POINTS_LIMIT });
  if (error) throw error;
  return { kind: 'points', points: (data || []) as WaterPoint[] };
}

/** Rounds the view so small pans and zooms reuse cached results. */
const queryView = (view: MapView): MapView => {
  const zoom = Math.floor(view.zoom);
  const step = zoom < POINTS_MIN_ZOOM ? cellSizeForZoom(zoom) * 4 : 0.1;
  return { zoom, bbox: snapBbox(view.bbox, step) };
};

const ZoneEau: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  // Unchecked types live in the URL; every type is checked by default.
  const hidden = useMemo(
    () => new Set((searchParams.get('masquer') || '').split(',').filter(Boolean)),
    [searchParams]
  );
  const activeTypes = useMemo(() => WATER_POINT_TYPES.filter((t) => !hidden.has(t)), [hidden]);
  const activeSet = useMemo(() => new Set<string>(activeTypes), [activeTypes]);
  const setHidden = (next: Set<string>) =>
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      const list = WATER_POINT_TYPES.filter((t) => next.has(t));
      if (list.length) p.set('masquer', list.join(','));
      else p.delete('masquer');
      return p;
    }, { replace: true });
  const toggleType = (tp: WaterPointType) => {
    const next = new Set(hidden);
    if (next.has(tp)) next.delete(tp); else next.add(tp);
    setHidden(next);
  };
  const setTypesChecked = (types: WaterPointType[], checked: boolean) => {
    const next = new Set(hidden);
    types.forEach((t) => (checked ? next.delete(t) : next.add(t)));
    setHidden(next);
  };

  const [showForm, setShowForm] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState<MapView>(FRANCE_VIEW);
  const debounce = useRef<number>();
  const onViewChange = useCallback((v: MapView) => {
    window.clearTimeout(debounce.current);
    debounce.current = window.setTimeout(() => setView(v), 300);
  }, []);
  useEffect(() => () => window.clearTimeout(debounce.current), []);

  const qView = queryView(view);
  const overview = qView.zoom < POINTS_MIN_ZOOM;
  const groupActive = (g: WaterPointGroup) => typesInGroup(g).some((t) => activeSet.has(t));
  const groupQuery = (g: WaterPointGroup, enabled: boolean) => ({
    queryKey: ['zone-eau', g, qView],
    queryFn: () => fetchGroup(g, qView),
    enabled,
    staleTime: 2 * 60 * 1000,
    placeholderData: (prev: GroupData | undefined) => prev,
  });
  // Potable points first, then the others, then water bodies.
  const potables = useQuery(groupQuery('potables', groupActive('potables')));
  const others = useQuery(groupQuery('non_verifies', groupActive('non_verifies') && !potables.isFetching));
  const bodies = useQuery(groupQuery('plans_eau', groupActive('plans_eau') && !potables.isFetching && !others.isFetching));
  const queries = [potables, others, bodies];
  const loading = queries.some((q) => q.isLoading);
  const loadError = queries.some((q) => q.isError);
  const reload = () => queryClient.invalidateQueries({ queryKey: ['zone-eau'] });

  const datasets = WATER_POINT_GROUPS.map((g, i) => (groupActive(g.id) ? queries[i].data : undefined)).filter(Boolean) as GroupData[];
  const gridRows = datasets.flatMap((d) => (d.kind === 'grid' ? d.rows : []));
  const allPoints = datasets.flatMap((d) => (d.kind === 'points' ? d.points : []));
  const truncated = datasets.some((d) => d.kind === 'points' && d.points.length >= POINTS_LIMIT);

  const shownPoints = useMemo(
    () => (overview ? [] : allPoints.filter((p) => activeSet.has(p.type))),
    [overview, allPoints, activeSet]
  );
  const cells = useMemo(
    () => (overview ? aggregateCells(gridRows, activeSet, cellSizeForZoom(qView.zoom)) : []),
    [overview, gridRows, activeSet, qView.zoom]
  );
  const counts = useMemo(
    () => countByType(overview ? gridRows : allPoints),
    [overview, gridRows, allPoints]
  );
  const shownTotal = overview ? cells.reduce((n, c) => n + c.count, 0) : shownPoints.length;

  const photoIds = shownPoints.filter((p) => p.photo_url).map((p) => p.id).sort();
  const { data: photoUrls = {} } = useQuery({
    queryKey: ['zone-eau-photos', photoIds],
    queryFn: () => signWaterPointPhotos(shownPoints.filter((p) => p.photo_url)),
    enabled: photoIds.length > 0,
    staleTime: 30 * 60 * 1000,
  });

  return (
    <Layout>
      <SEOHead
        title="Zone d'Eau — carte communautaire des points d'eau | InfoEau"
        description="Carte collaborative des fontaines, robinets, sources, puits et plans d'eau, issue d'OpenStreetMap et des contributions des visiteurs d'InfoEau."
        noindex
      />
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-green-50">
        <section className="py-6 md:py-12 px-4">
          <div className="container mx-auto max-w-6xl">
            <div className="text-center mb-6 md:mb-8">
              <h1 className="text-2xl md:text-4xl font-bold text-gray-900 mb-3 flex items-center justify-center gap-2">
                <Droplets className="w-7 h-7 md:w-9 md:h-9 text-blue-600" />
                <span>Zone d&apos;Eau</span>
              </h1>
              <p className="text-sm md:text-lg text-gray-600 max-w-3xl mx-auto">
                La carte communautaire des points d&apos;eau : fontaines,
                robinets, points camping-car, sources, puits et plans d&apos;eau,
                issus d&apos;OpenStreetMap et des contributions modérées des visiteurs.
              </p>
            </div>

            <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 flex gap-3 max-w-4xl mx-auto">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-amber-900">
                <span className="font-semibold">
                  Informations communautaires, non vérifiées officiellement.
                </span>{' '}
                La potabilité affichée est déclarative et n&apos;a aucune valeur
                sanitaire. Les lacs, étangs et réservoirs ne sont jamais potables.
                En cas de doute, ne consommez pas l&apos;eau.
              </p>
            </div>

            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
                aria-controls="zone-eau-filtres"
                className="min-h-[44px] md:hidden"
              >
                <SlidersHorizontal className="w-4 h-4 mr-2" />
                Filtres ({activeTypes.length}/{WATER_POINT_TYPES.length})
              </Button>
              <Button
                onClick={() => setShowForm((v) => !v)}
                className="bg-blue-600 hover:bg-blue-700 min-h-[44px]"
              >
                <Plus className="w-4 h-4 mr-2" />
                Signaler un point d&apos;eau
              </Button>
            </div>

            {showForm && (
              <div className="mb-8 max-w-3xl mx-auto">
                <WaterPointForm onSubmitted={reload} />
              </div>
            )}

            <div className="mb-6 grid gap-4 md:grid-cols-[280px_1fr]">
              <div
                id="zone-eau-filtres"
                className={`${filtersOpen ? 'block' : 'hidden'} md:block rounded-lg border border-border bg-card p-3 md:max-h-[560px] md:overflow-y-auto`}
              >
                <div className="flex gap-2 mb-3">
                  <Button variant="outline" size="sm" className="min-h-[44px] flex-1" onClick={() => setTypesChecked(WATER_POINT_TYPES, true)}>
                    Tout cocher
                  </Button>
                  <Button variant="outline" size="sm" className="min-h-[44px] flex-1" onClick={() => setTypesChecked(WATER_POINT_TYPES, false)}>
                    Tout décocher
                  </Button>
                </div>
                {WATER_POINT_GROUPS.map((g) => {
                  const types = typesInGroup(g.id);
                  const allOn = types.every((t) => activeSet.has(t));
                  return (
                    <fieldset key={g.id} aria-labelledby={`zone-eau-groupe-${g.id}`} className="mb-3 last:mb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span id={`zone-eau-groupe-${g.id}`} className="text-sm font-semibold text-foreground">{g.label}</span>
                        <Button variant="ghost" size="sm" className="min-h-[44px] px-2 text-xs" onClick={() => setTypesChecked(types, !allOn)}>
                          {allOn ? 'Décocher' : 'Cocher'}
                          <span className="sr-only"> le groupe {g.label}</span>
                        </Button>
                      </div>
                      <ul>
                        {types.map((tp) => {
                          const meta = WATER_POINT_TYPE_META[tp];
                          const id = `zone-eau-type-${tp}`;
                          return (
                            <li key={tp}>
                              <label htmlFor={id} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md px-1 text-sm hover:bg-muted">
                                <Checkbox id={id} checked={activeSet.has(tp)} onCheckedChange={() => toggleType(tp)} className="h-5 w-5 min-h-0 min-w-0" />
                                <span className="inline-block h-3 w-3 flex-shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden="true" />
                                <span className="flex-1">{meta.label}</span>
                                {counts[tp] != null && (
                                  <span className="text-xs tabular-nums text-muted-foreground">{counts[tp]!.toLocaleString('fr-FR')}</span>
                                )}
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </fieldset>
                  );
                })}
                <p className="mt-2 text-xs text-muted-foreground">Nombres calculés sur la zone affichée.</p>
              </div>

              <MapLoader>
                <LazyWaterPointsMap
                  points={shownPoints}
                  photoUrls={photoUrls}
                  cells={cells}
                  legendTypes={activeTypes}
                  onViewChange={onViewChange}
                />
              </MapLoader>
            </div>

            <p className="text-xs text-gray-500 text-center mb-2">
              Données enrichies par les contributeurs{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="underline hover:text-blue-600"
              >
                OpenStreetMap
              </a>
              , sous licence ODbL.
            </p>

            <p aria-live="polite" className="text-sm text-gray-600 flex items-center gap-2 justify-center">
              <MapPin className="w-4 h-4 text-blue-600" />
              {loading
                ? 'Chargement des points d\u2019eau…'
                : `${shownTotal.toLocaleString('fr-FR')} point${shownTotal > 1 ? 's' : ''} d\u2019eau dans la zone affichée${overview ? ' — zoomez pour voir chaque point' : ''}`}
            </p>
            {truncated && !overview && (
              <p className="mt-1 text-center text-xs text-muted-foreground">
                Zone très dense : seule une partie des points est affichée. Zoomez pour tout voir.
              </p>
            )}
            {loadError && (
              <div role="alert" className="mt-3 text-center text-sm text-destructive">
                <p>Les points d’eau n’ont pas pu être chargés.</p>
                <Button variant="outline" onClick={reload} className="mt-2 min-h-[44px]">Réessayer</Button>
              </div>
            )}
            {!loading && !loadError && shownTotal === 0 && (
              <p role="status" className="mt-3 text-center text-sm text-muted-foreground">
                {activeTypes.length === 0
                  ? 'Aucun type sélectionné : cochez au moins un type de point d’eau.'
                  : 'Aucun point d’eau des types sélectionnés dans cette zone.'}
              </p>
            )}
          </div>
        </section>
      </div>
    </Layout>
  );
};

export default ZoneEau;
