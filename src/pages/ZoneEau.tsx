import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, MapPin, Plus, Droplets, SlidersHorizontal, X, Navigation } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerClose, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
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
  POTABILITE_META,
  isWaterBody,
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
  directionsUrl,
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
  const [view, setView] = useState<MapView | null>(null);
  const viewReady = useRef(false);
  const debounce = useRef<number>();
  const onViewChange = useCallback((v: MapView) => {
    window.clearTimeout(debounce.current);
    if (!viewReady.current) {
      viewReady.current = true;
      setView(v);
      return;
    }
    debounce.current = window.setTimeout(() => setView(v), 300);
  }, []);
  useEffect(() => () => window.clearTimeout(debounce.current), []);

  const qView = queryView(view ?? FRANCE_VIEW);
  const overview = qView.zoom < POINTS_MIN_ZOOM;
  const groupActive = (g: WaterPointGroup) => typesInGroup(g).some((t) => activeSet.has(t));
  const groupQuery = (g: WaterPointGroup, enabled: boolean) => ({
    queryKey: ['zone-eau', g, qView],
    queryFn: () => fetchGroup(g, qView),
    enabled: enabled && view !== null,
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

  const isDesktop = useIsDesktop();
  // The map fills the window below its own top edge, so the floating buttons stay above the fold.
  const mapSlot = useRef<HTMLDivElement>(null);
  const [mapHeight, setMapHeight] = useState<number>();
  useEffect(() => {
    const measure = () => {
      const el = mapSlot.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const h = window.innerHeight - top - (isDesktop ? 40 : 0);
      setMapHeight(Math.max(isDesktop ? 600 : 420, Math.round(h)));
    };
    measure();
    window.addEventListener('resize', measure);
    const t = window.setTimeout(measure, 800);
    return () => { window.removeEventListener('resize', measure); window.clearTimeout(t); };
  }, [isDesktop]);
  const [panelMore, setPanelMore] = useState(false);
  const onPanelScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    setPanelMore(el.scrollTop + el.clientHeight < el.scrollHeight - 8);
  };
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = panelRef.current;
    if (el) setPanelMore(el.scrollTop + el.clientHeight < el.scrollHeight - 8);
  }, [mapHeight, counts]);
  const [selected, setSelected] = useState<WaterPoint | null>(null);
  const [warningOpen, setWarningOpen] = useState(false);

  const statusText = loading
    ? 'Chargement des points d\u2019eau…'
    : `${shownTotal.toLocaleString('fr-FR')} point${shownTotal > 1 ? 's' : ''} d\u2019eau dans la zone affichée${overview ? ' — zoomez pour voir chaque point' : ''}`;

  const filters = (
    <div>
      <div className="flex gap-2 mb-2">
        <Button variant="outline" size="sm" className="min-h-[44px] lg:min-h-[40px] flex-1" onClick={() => setTypesChecked(WATER_POINT_TYPES, true)}>
          Tout cocher
        </Button>
        <Button variant="outline" size="sm" className="min-h-[44px] lg:min-h-[40px] flex-1" onClick={() => setTypesChecked(WATER_POINT_TYPES, false)}>
          Tout décocher
        </Button>
      </div>
      {WATER_POINT_GROUPS.map((g) => {
        const types = typesInGroup(g.id);
        const allOn = types.every((t) => activeSet.has(t));
        return (
          <fieldset key={g.id} aria-labelledby={`zone-eau-groupe-${g.id}`} className="mb-1 last:mb-0">
            <div className="flex items-center justify-between gap-2">
              <span id={`zone-eau-groupe-${g.id}`} className="text-sm font-semibold text-foreground">{g.label}</span>
              <Button variant="ghost" size="sm" className="min-h-[44px] lg:min-h-[36px] px-2 text-xs" onClick={() => setTypesChecked(types, !allOn)}>
                {allOn ? 'Décocher' : 'Cocher'}
                <span className="sr-only"> le groupe {g.label}</span>
              </Button>
            </div>
            <ul>
              {types.map((tp) => {
                const meta = WATER_POINT_TYPE_META[tp];
                const id = `zone-eau-type-${tp}${isDesktop ? '' : '-m'}`;
                return (
                  <li key={tp}>
                    <label htmlFor={id} className="flex min-h-[44px] lg:min-h-[40px] cursor-pointer items-center gap-3 rounded-md px-1 text-sm hover:bg-muted">
                      <Checkbox id={id} checked={activeSet.has(tp)} onCheckedChange={() => toggleType(tp)} className="h-5 w-5 min-h-0 min-w-0" />
                      <span className="inline-block h-3 w-3 flex-shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden="true" />
                      <span className="flex-1 leading-tight">{meta.label}</span>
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
      <p className="mt-1 text-xs text-muted-foreground">Nombres calculés sur la zone affichée.</p>
    </div>
  );

  const notices = (
    <>
      {truncated && !overview && (
        <p className="text-xs text-muted-foreground">Zone très dense : seule une partie des points est affichée. Zoomez pour tout voir.</p>
      )}
      {loadError && (
        <div role="alert" className="text-sm text-destructive">
          <p>Les points d’eau n’ont pas pu être chargés.</p>
          <Button variant="outline" onClick={reload} className="mt-2 min-h-[44px]">Réessayer</Button>
        </div>
      )}
      {!loading && !loadError && shownTotal === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          {activeTypes.length === 0
            ? 'Aucun type sélectionné : cochez au moins un type de point d’eau.'
            : 'Aucun point d’eau des types sélectionnés dans cette zone.'}
        </p>
      )}
    </>
  );

  const osmCredit = (
    <>
      Données{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer nofollow" className="underline hover:text-blue-600">
        OpenStreetMap
      </a>{' '}
      (ODbL) et contributeurs
    </>
  );

  const mapStyle = { height: mapHeight ? `${mapHeight}px` : isDesktop ? 'max(600px, calc(100vh - 12rem))' : 'calc(100svh - 10rem)' };
  const map = (
    <MapLoader loadOnInteraction={false}>
      <LazyWaterPointsMap
        points={shownPoints}
        photoUrls={photoUrls}
        cells={cells}
        onViewChange={onViewChange}
        onPointSelect={isDesktop ? undefined : setSelected}
        className={isDesktop ? 'h-full rounded-lg shadow-lg' : 'h-full'}
      />
    </MapLoader>
  );

  const selectedMeta = selected ? WATER_POINT_TYPE_META[selected.type] : null;

  return (
    <Layout>
      <SEOHead
        title="Zone d'Eau — carte communautaire des points d'eau | InfoEau"
        description="Carte collaborative des fontaines, robinets, sources, puits et plans d'eau, issue d'OpenStreetMap et des contributions des visiteurs d'InfoEau."
        noindex
      />
      {isDesktop ? (
        <div className="bg-gradient-to-br from-blue-50 via-white to-green-50">
          <section className="mx-auto max-w-[1600px] px-4 xl:px-6 py-4">
            <div className="mb-3 flex items-center gap-4">
              <h1 className="flex flex-shrink-0 items-center gap-2 text-2xl font-bold text-gray-900">
                <Droplets className="h-7 w-7 text-blue-600" />
                <span>Zone d&apos;Eau</span>
              </h1>
              <p className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600" />
                <span>
                  <span className="font-semibold">Informations communautaires, non vérifiées officiellement.</span>{' '}
                  Potabilité déclarative, sans valeur sanitaire. Lacs, étangs et réservoirs : jamais potables. En cas de doute, ne buvez pas.
                </span>
              </p>
              <Button onClick={() => setShowForm(true)} className="min-h-[44px] flex-shrink-0 bg-blue-600 hover:bg-blue-700">
                <Plus className="mr-2 h-4 w-4" />
                Signaler un point d&apos;eau
              </Button>
            </div>

            <div className="grid grid-cols-[300px_1fr] gap-4">
              <aside
                id="zone-eau-filtres"
                aria-label="Filtres des types de points d’eau"
                style={mapStyle}
                className="sticky top-20 flex flex-col rounded-lg border border-border bg-card"
              >
                <div ref={panelRef} onScroll={onPanelScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">{filters}</div>
                {panelMore && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 flex h-12 items-end justify-center rounded-b-lg bg-gradient-to-t from-card to-transparent pb-1 text-xs text-muted-foreground">
                    ▾ Plus de types
                  </div>
                )}
              </aside>
              <div className="min-w-0">
                <div ref={mapSlot} style={mapStyle} className="relative">
                  {map}
                  <p aria-live="polite" className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-background/95 px-4 py-1.5 text-sm font-medium text-foreground shadow">
                    <MapPin className="h-4 w-4 flex-shrink-0 text-blue-600" />
                    {statusText}
                  </p>
                </div>
                <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
                  <div>{notices}</div>
                  <p className="text-xs text-muted-foreground">{osmCredit}</p>
                </div>
              </div>
            </div>
          </section>
          <Dialog open={showForm} onOpenChange={setShowForm}>
            <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
              <DialogTitle className="sr-only">Signaler un point d&apos;eau</DialogTitle>
              <WaterPointForm onSubmitted={reload} />
            </DialogContent>
          </Dialog>
        </div>
      ) : (
        <div className="overflow-x-hidden">
          <div className="flex items-center gap-2 px-3 py-2">
            <h1 className="flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap text-lg font-bold text-gray-900">
              <Droplets className="h-5 w-5 text-blue-600" />
              Zone d&apos;Eau
            </h1>
            <button
              type="button"
              onClick={() => setWarningOpen((v) => !v)}
              aria-expanded={warningOpen}
              aria-controls="zone-eau-avertissement"
              className="ml-auto flex min-h-[44px] min-w-0 items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 text-left text-xs text-amber-900"
            >
              <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600" />
              <span className="truncate font-semibold">Non vérifié officiellement</span>
              <span className="flex-shrink-0 underline">{warningOpen ? 'Fermer' : 'En savoir plus'}</span>
            </button>
          </div>
          {warningOpen && (
            <p id="zone-eau-avertissement" className="mx-3 mb-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              Informations communautaires, non vérifiées officiellement. La potabilité affichée est déclarative et
              n&apos;a aucune valeur sanitaire. Les lacs, étangs et réservoirs ne sont jamais potables. En cas de doute,
              ne consommez pas l&apos;eau.
            </p>
          )}

          <div ref={mapSlot} style={mapStyle} className="relative">
            {map}
            <p aria-live="polite" className="pointer-events-none absolute left-3 right-16 top-3 w-fit rounded-2xl bg-background/95 px-3 py-1 text-xs font-medium text-foreground shadow">
              {statusText}
            </p>
            {/* Right padding keeps the buttons clear of the global chat launcher. */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 pb-8 pl-3 pr-24">
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => setFiltersOpen(true)}
                  variant="secondary"
                  className="pointer-events-auto min-h-[48px] bg-background shadow-lg"
                  aria-controls="zone-eau-filtres"
                  aria-expanded={filtersOpen}
                >
                  <SlidersHorizontal className="mr-2 h-4 w-4" />
                  Filtres ({activeTypes.length})
                </Button>
                <Button onClick={() => setShowForm(true)} className="pointer-events-auto min-h-[48px] bg-blue-600 shadow-lg hover:bg-blue-700">
                  <Plus className="mr-1 h-4 w-4" />
                  Signaler
                  <span className="sr-only"> un point d&apos;eau</span>
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-2 px-3 py-3 text-center">
            {notices}
            <p className="text-xs text-gray-500">{osmCredit}</p>
          </div>

          <Drawer open={filtersOpen} onOpenChange={setFiltersOpen} shouldScaleBackground={false}>
            <DrawerContent id="zone-eau-filtres" className="max-h-[85svh]">
              <DrawerHeader className="flex items-center justify-between py-2 text-left">
                <DrawerTitle>Filtres ({activeTypes.length}/{WATER_POINT_TYPES.length})</DrawerTitle>
                <DrawerClose asChild>
                  <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Fermer les filtres"><X className="h-5 w-5" /></Button>
                </DrawerClose>
              </DrawerHeader>
              <div className="overflow-y-auto px-4 pb-4">{filters}</div>
              <div className="border-t border-border p-3">
                <DrawerClose asChild>
                  <Button className="min-h-[48px] w-full">Voir {shownTotal.toLocaleString('fr-FR')} point{shownTotal > 1 ? 's' : ''}</Button>
                </DrawerClose>
              </div>
            </DrawerContent>
          </Drawer>

          <Drawer open={showForm} onOpenChange={setShowForm} shouldScaleBackground={false}>
            <DrawerContent className="h-[100svh] max-h-[100svh] rounded-none">
              <DrawerHeader className="flex items-center justify-between py-2 text-left">
                <DrawerTitle>Signaler un point d&apos;eau</DrawerTitle>
                <DrawerClose asChild>
                  <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Fermer le formulaire"><X className="h-5 w-5" /></Button>
                </DrawerClose>
              </DrawerHeader>
              <div className="overflow-y-auto px-3 pb-6">
                <WaterPointForm onSubmitted={reload} />
              </div>
            </DrawerContent>
          </Drawer>

          <Drawer open={!!selected} onOpenChange={(o) => !o && setSelected(null)} shouldScaleBackground={false}>
            <DrawerContent className="max-h-[80svh]">
              {selected && selectedMeta && (
                <div className="overflow-y-auto px-4 pb-5 text-[15px] leading-relaxed">
                  <DrawerHeader className="flex items-center justify-between px-0 py-2 text-left">
                    <DrawerTitle className="flex items-center gap-2">
                      <span className="inline-block h-3 w-3 rounded-full" style={{ background: selectedMeta.color }} aria-hidden="true" />
                      {selectedMeta.label}
                    </DrawerTitle>
                    <DrawerClose asChild>
                      <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Fermer la fiche"><X className="h-5 w-5" /></Button>
                    </DrawerClose>
                  </DrawerHeader>
                  {photoUrls[selected.id] && <img src={photoUrls[selected.id]} alt="" className="mb-2 w-full rounded-md" />}
                  {selected.description && <p className="mb-2 text-foreground">{selected.description}</p>}
                  {selected.accessibilite && <p className="mb-2 text-muted-foreground"><strong>Accès :</strong> {selected.accessibilite}</p>}
                  {isWaterBody(selected.type) && <p className="mb-2 font-bold text-destructive">Non potable — ne pas boire cette eau.</p>}
                  <p className="text-muted-foreground">{POTABILITE_META[selected.statut_potabilite]?.label}</p>
                  <p className="mt-2 text-sm">Coordonnées : {selected.latitude}, {selected.longitude}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Source : {selected.source_donnee === 'import_osm' ? 'OpenStreetMap' : selected.source_donnee === 'officiel' ? 'Source officielle' : 'Contribution citoyenne'}
                    {selected.updated_at ? ` · mis à jour le ${new Date(selected.updated_at).toLocaleDateString('fr-FR')}` : ''}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button asChild className="min-h-[48px] flex-1">
                      <a href={directionsUrl(selected.latitude, selected.longitude)} target="_blank" rel="noopener noreferrer">
                        <Navigation className="mr-2 h-4 w-4" />Itinéraire
                      </a>
                    </Button>
                    {/^osm:(node|way|relation)\/\d+$/.test(selected.source_ref ?? '') && (
                      <Button asChild variant="outline" className="min-h-[48px] flex-1">
                        <a href={`https://www.openstreetmap.org/${selected.source_ref!.slice(4)}`} target="_blank" rel="noopener noreferrer">Fiche OpenStreetMap</a>
                      </Button>
                    )}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">Signalement communautaire, non vérifié officiellement.</p>
                </div>
              )}
            </DrawerContent>
          </Drawer>
        </div>
      )}
    </Layout>
  );
};

/** True from 1024 px, matching Tailwind's lg breakpoint. */
function useIsDesktop() {
  const query = '(min-width: 1024px)';
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return match;
}

export default ZoneEau;
