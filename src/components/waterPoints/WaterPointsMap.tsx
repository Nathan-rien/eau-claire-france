import React, { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MapboxSecurityService } from '@/services/mapboxSecurityService';
import {
  WaterPoint,
  WaterPointType,
  WATER_POINT_TYPES,
  WATER_POINT_TYPE_META,
  POTABILITE_META,
  isWaterBody,
} from '@/data/waterPoints';
import type { MapCell, MapView } from '@/lib/zoneEauView';

interface WaterPointsMapProps {
  points: WaterPoint[];
  photoUrls?: Record<string, string>;
  height?: number;
  /** Aggregated overview cells, shown instead of points at low zoom. */
  cells?: MapCell[];
  /** Types shown in the legend; defaults to every type. */
  legendTypes?: WaterPointType[];
  onViewChange?: (view: MapView) => void;
}

const SOURCE_ID = 'water-points';
const CELLS_ID = 'water-cells';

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
  height = 560,
  cells = [],
  legendTypes = WATER_POINT_TYPES,
  onViewChange,
}) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const loadedRef = useRef(false);
  const latestData = useRef({ points, photoUrls, cells, onViewChange });
  latestData.current = { points, photoUrls, cells, onViewChange };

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
    map.current = new mapboxgl.Map(
      MapboxSecurityService.createSecureMapOptions(mapContainer.current)
    );
    map.current.addControl(new mapboxgl.NavigationControl(), 'top-right');

    map.current.on('load', () => {
      if (!map.current) return;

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
        const p = f.properties as Record<string, string>;
        const coords = (f.geometry as GeoJSON.Point).coordinates as [
          number,
          number
        ];
        const html = `
          <div style="padding:8px;min-width:210px;max-width:260px">
            <h3 style="font-weight:700;font-size:14px;margin:0 0 6px">${escapeHtml(
              p.typeLabel || ''
            )}</h3>
            ${
              p.photo
                ? `<img src="${p.photo}" alt="" style="width:100%;border-radius:6px;margin-bottom:6px" />`
                : ''
            }
            ${
              p.description
                ? `<p style="font-size:12px;color:#334155;margin:0 0 6px">${escapeHtml(
                    p.description
                  )}</p>`
                : ''
            }
            ${
              p.accessibilite
                ? `<p style="font-size:11px;color:#64748b;margin:0 0 6px"><strong>Accès :</strong> ${escapeHtml(
                    p.accessibilite
                  )}</p>`
                : ''
            }
            ${p.waterBody ? '<p style="font-size:12px;font-weight:700;color:#b91c1c;margin:0 0 6px">Non potable — ne pas boire cette eau.</p>' : ''}
            <p style="font-size:11px;color:#64748b;margin:0">${escapeHtml(
              p.potabilite || ''
            )}</p>
            <p style="font-size:11px;margin:6px 0 0">Coordonnées : ${escapeHtml(String(p.latitude))}, ${escapeHtml(String(p.longitude))}</p>
            <p style="font-size:11px;margin:6px 0 0">Source : ${escapeHtml(p.sourceLabel || '')}${p.importedAt ? ` · Importé / mis à jour le ${escapeHtml(p.importedAt)}` : ''}</p>
            ${/^osm:(node|way|relation)\/\d+$/.test(p.sourceRef || '') ? `<a href="https://www.openstreetmap.org/${p.sourceRef.slice(4)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;text-decoration:underline">Voir la fiche OpenStreetMap</a>` : ''}
            <p style="font-size:10px;color:#94a3b8;margin:6px 0 0">Signalement communautaire, non vérifié officiellement.</p>
          </div>
        `;
        new mapboxgl.Popup({ offset: 14, maxWidth: '280px' })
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

  return (
    <div className="relative">
      <div
        ref={mapContainer}
        className="w-full rounded-lg overflow-hidden shadow-lg"
        style={{ height: `${height}px` }}
      />
      <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur rounded-lg shadow-lg p-3 max-w-[220px] max-h-[45%] overflow-y-auto">
        <p className="text-xs font-semibold text-gray-700 mb-2">
          Types de points
        </p>
        <ul className="space-y-1">
          {legendTypes.length === 0 && <li className="text-xs text-gray-500">Aucun type sélectionné</li>}
          {legendTypes.map((key) => { const meta = WATER_POINT_TYPE_META[key]; return (
            <li key={key} className="flex items-center gap-2 text-xs">
              <span
                className="inline-block w-3 h-3 rounded-full"
                style={{ background: meta.color }}
              />
              <span className="text-gray-700">{meta.group === 'plans_eau' ? `${meta.short} (non potable)` : meta.short}</span>
            </li>
          ); })}
        </ul>
      </div>
    </div>
  );
};

export default WaterPointsMap;
