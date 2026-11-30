import React, { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MapboxSecurityService } from '@/services/mapboxSecurityService';
import {
  WaterPoint,
  WATER_POINT_TYPE_META,
  POTABILITE_META,
  isWaterBody,
} from '@/data/waterPoints';
import { directionsUrl, type MapCell, type MapView } from '@/lib/zoneEauView';

interface WaterPointsMapProps {
  points: WaterPoint[];
  photoUrls?: Record<string, string>;
  /** Classes setting the map size and shape. */
  className?: string;
  /** When set, a tapped point is handed over instead of opening a popup. */
  onPointSelect?: (point: WaterPoint) => void;
  /** Aggregated overview cells, shown instead of points at low zoom. */
  cells?: MapCell[];
  onViewChange?: (view: MapView) => void;
}

const SOURCE_ID = 'water-points';
const CELLS_ID = 'water-cells';

/** Restore an explicit URL camera; otherwise fit metropolitan France without animation. */
export function initialWaterMapView(url: URL, desktop: boolean) {
  const hash = /^#(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)(?:\/.*)?$/.exec(url.hash);
  const center = url.searchParams.get('center')?.split(',');
  const zoom = hash ? Number(hash[1]) : Number(url.searchParams.get('zoom') ?? NaN);
  const lat = hash ? Number(hash[2]) : Number(center?.[1] ?? url.searchParams.get('lat') ?? NaN);
  const lon = hash ? Number(hash[3]) : Number(center?.[0] ?? url.searchParams.get('lng') ?? url.searchParams.get('lon') ?? NaN);
  if ([zoom, lat, lon].every(Number.isFinite) && zoom >= 1 && zoom <= 18 && Math.abs(lat) <= 85 && Math.abs(lon) <= 180) {
    return { center: [lon, lat] as [number, number], zoom };
  }
  return {
    bounds: [[-5.5, 41.0], [10.0, 51.5]] as [[number, number], [number, number]],
    fitBoundsOptions: {
      padding: desktop ? { top: 24, bottom: 48, left: 24, right: 24 } : { top: 48, bottom: 88, left: 8, right: 8 },
      duration: 0,
      retainPadding: false,
    },
  };
}

const cellsGeoJson = (cells: MapCell[]) => ({
  type: 'FeatureCollection' as const,
  features: cells.map((c) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [c.lon, c.lat] },
    properties: { count: c.count, label: c.count >= 1000 ? `${Math.round(c.count / 100) / 10}k` : String(c.count) },
  })),
});

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const WaterPointsMap: React.FC<WaterPointsMapProps> = ({
  points,
  photoUrls = {},
  className = 'h-[560px] rounded-lg shadow-lg',
  cells = [],
  onViewChange,
  onPointSelect,
}) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const loadedRef = useRef(false);
  const latestData = useRef({ points, photoUrls, cells, onViewChange, onPointSelect });
  latestData.current = { points, photoUrls, cells, onViewChange, onPointSelect };

  const toGeoJson = (list: WaterPoint[]) => ({
    type: 'FeatureCollection' as const,
    features: list.map((p) => ({
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [p.longitude, p.latitude],
      },
      properties: {
        id: p.id,
        type: p.type,
        color: WATER_POINT_TYPE_META[p.type]?.color ?? '#64748b',
        typeLabel: WATER_POINT_TYPE_META[p.type]?.label ?? 'Point d\u2019eau',
        description: p.description ?? '',
        accessibilite: p.accessibilite ?? '',
        potabilite: POTABILITE_META[p.statut_potabilite]?.label ?? '',
        waterBody: isWaterBody(p.type) ? '1' : '',
        photo: latestData.current.photoUrls[p.id] ?? '',
        sourceLabel: p.source_donnee === 'import_osm' ? 'OpenStreetMap' : p.source_donnee === 'officiel' ? 'Source officielle' : 'Contribution citoyenne',
        sourceRef: p.source_ref ?? '',
        importedAt: p.updated_at ? new Date(p.updated_at).toLocaleDateString('fr-FR') : '',
        latitude: p.latitude,
        longitude: p.longitude,
      },
    })),
  });

  // Init map once
  useEffect(() => {
    if (!mapContainer.current) return;

    MapboxSecurityService.configureMapbox(mapboxgl);
    const initialView = initialWaterMapView(new URL(window.location.href), window.matchMedia('(min-width: 1024px)').matches);
    map.current = new mapboxgl.Map(
      { ...MapboxSecurityService.createSecureMapOptions(mapContainer.current), projection: 'mercator', ...('center' in initialView ? initialView : {}) }
    );
    if (initialView.bounds) map.current.fitBounds(initialView.bounds, initialView.fitBoundsOptions);
    map.current.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    map.current.addControl(
      new mapboxgl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false, showUserLocation: true }),
      'top-right'
    );
    const resizeObserver = new ResizeObserver(() => map.current?.resize());
    resizeObserver.observe(mapContainer.current);

    map.current.on('load', () => {
      if (!map.current) return;
      // The page has now sized the map; fit before emitting the first query viewport.
      map.current.resize();
      if (initialView.bounds) map.current.fitBounds(initialView.bounds, initialView.fitBoundsOptions);

      map.current.addSource(SOURCE_ID, {
        type: 'geojson',
        data: toGeoJson(latestData.current.points),
        cluster: true,
        clusterMaxZoom: 13,
        clusterRadius: 50,
      });

      map.current.addSource(CELLS_ID, { type: 'geojson', data: cellsGeoJson(latestData.current.cells) });
      map.current.addLayer({
        id: 'wp-cells',
        type: 'circle',
        source: CELLS_ID,
        paint: {
          'circle-color': '#2563eb',
          'circle-opacity': 0.8,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
          'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 1, 12, 100, 18, 1000, 26, 10000, 34],
        },
      });
      map.current.addLayer({
        id: 'wp-cells-count',
        type: 'symbol',
        source: CELLS_ID,
        layout: { 'text-field': ['get', 'label'], 'text-size': 11, 'text-allow-overlap': true },
        paint: { 'text-color': '#ffffff' },
      });
      map.current.on('click', 'wp-cells', (e) => {
        const f = e.features?.[0];
        if (!f || !map.current) return;
        map.current.easeTo({
          center: (f.geometry as GeoJSON.Point).coordinates as [number, number],
          zoom: Math.min(map.current.getZoom() + 2, 12),
        });
      });

      const emitView = () => {
        const m = map.current;
        const cb = latestData.current.onViewChange;
        if (!m || !cb) return;
        const b = m.getBounds();
        cb({ bbox: { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }, zoom: m.getZoom() });
      };
      map.current.on('moveend', emitView);
      emitView();

      map.current.addLayer({
        id: 'wp-clusters',
        type: 'circle',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#3b82f6',
          'circle-opacity': 0.85,
          'circle-stroke-width': 3,
          'circle-stroke-color': '#ffffff',
          'circle-radius': [
            'step',
            ['get', 'point_count'],
            16,
            10,
            22,
            50,
            30,
          ],
        },
      });

      map.current.addLayer({
        id: 'wp-cluster-count',
        type: 'symbol',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12,
        },
        paint: { 'text-color': '#ffffff' },
      });

      map.current.addLayer({
        id: 'wp-unclustered',
        type: 'circle',
        source: SOURCE_ID,
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': 9,
          'circle-stroke-width': 3,
          'circle-stroke-color': '#ffffff',
        },
      });

      // Zoom into a cluster on click
      map.current.on('click', 'wp-clusters', (e) => {
        const currentMap = map.current;
        if (!currentMap) return;
        const features = currentMap.queryRenderedFeatures(e.point, {
          layers: ['wp-clusters'],
        });
        const clusterId = features[0]?.properties?.cluster_id;
        if (clusterId == null) return;
        const source = currentMap.getSource(SOURCE_ID) as mapboxgl.GeoJSONSource;
        source.getClusterExpansionZoom(clusterId, (err, zoom) => {
          if (err || !map.current) return;
          map.current.easeTo({
            center: (features[0].geometry as GeoJSON.Point)
              .coordinates as [number, number],
            zoom,
          });
        });
      });

      map.current.on('click', 'wp-unclustered', (e) => {
        const f = e.features?.[0];
        if (!f || !map.current) return;
        const select = latestData.current.onPointSelect;
        if (select) {
          const point = latestData.current.points.find((x) => x.id === f.properties?.id);
          if (point) { select(point); return; }
        }
        const p = f.properties as Record<string, string>;
        const coords = (f.geometry as GeoJSON.Point).coordinates as [
          number,
          number
        ];
        const html = `
          <div style="padding:4px 2px;min-width:220px;max-width:300px;font-size:13px;line-height:1.45;color:#0f172a">
            <h3 style="font-weight:700;font-size:15px;margin:0 0 6px">${escapeHtml(p.typeLabel || '')}</h3>
            ${p.photo ? `<img src="${p.photo}" alt="" style="width:100%;border-radius:6px;margin-bottom:6px" />` : ''}
            ${p.description ? `<p style="margin:0 0 6px;color:#334155">${escapeHtml(p.description)}</p>` : ''}
            ${p.accessibilite ? `<p style="margin:0 0 6px;color:#475569"><strong>Accès :</strong> ${escapeHtml(p.accessibilite)}</p>` : ''}
            ${p.waterBody ? '<p style="font-weight:700;color:#b91c1c;margin:0 0 6px">Non potable — ne pas boire cette eau.</p>' : ''}
            <p style="margin:0;color:#475569">${escapeHtml(p.potabilite || '')}</p>
            <p style="margin:6px 0 0">Coordonnées : ${escapeHtml(String(p.latitude))}, ${escapeHtml(String(p.longitude))}</p>
            <p style="margin:6px 0 0;color:#475569">Source : ${escapeHtml(p.sourceLabel || '')}${p.importedAt ? ` · Importé / mis à jour le ${escapeHtml(p.importedAt)}` : ''}</p>
            <p style="margin:8px 0 0;display:flex;gap:12px;flex-wrap:wrap">
              <a href="${directionsUrl(Number(p.latitude), Number(p.longitude))}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;font-weight:600">Itinéraire</a>
              ${/^osm:(node|way|relation)\/\d+$/.test(p.sourceRef || '') ? `<a href="https://www.openstreetmap.org/${p.sourceRef.slice(4)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Fiche OpenStreetMap</a>` : ''}
            </p>
            <p style="color:#64748b;margin:6px 0 0">Signalement communautaire, non vérifié officiellement.</p>
          </div>
        `;
        new mapboxgl.Popup({ offset: 14, maxWidth: '320px' })
          .setLngLat(coords)
          .setHTML(html)
          .addTo(map.current);
      });

      ['wp-clusters', 'wp-unclustered', 'wp-cells'].forEach((layer) => {
        map.current?.on('mouseenter', layer, () => {
          if (map.current) map.current.getCanvas().style.cursor = 'pointer';
        });
        map.current?.on('mouseleave', layer, () => {
          if (map.current) map.current.getCanvas().style.cursor = '';
        });
      });

      loadedRef.current = true;
    });

    return () => {
      resizeObserver.disconnect();
      loadedRef.current = false;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep data in sync with filters
  useEffect(() => {
    if (!map.current || !loadedRef.current) return;
    const source = map.current.getSource(SOURCE_ID) as
      | mapboxgl.GeoJSONSource
      | undefined;
    source?.setData(toGeoJson(points) as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, photoUrls]);

  useEffect(() => {
    if (!map.current || !loadedRef.current) return;
    (map.current.getSource(CELLS_ID) as mapboxgl.GeoJSONSource | undefined)?.setData(cellsGeoJson(cells) as never);
  }, [cells]);

  return <div ref={mapContainer} className={`w-full overflow-hidden ${className}`} />;
};

export default WaterPointsMap;
