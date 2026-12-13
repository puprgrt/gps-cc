'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  TileLayer,
  Tooltip as LeafletTooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, Layers, RotateCcw, Trash2, X } from 'lucide-react';
import type {
  CommandCenterAssetRecord,
  CommandCenterCameraRecord,
  CommandCenterIncidentRecord,
} from '@/lib/commandCenterAnalytics';
import type {
  AssetGeometryType,
  GeoJsonGeometry,
  SimasetProximityAlert,
} from '@/domain/simaset';
import {
  ASSET_CONDITION_META,
  ASSET_GROUP_META,
  normalizeAssetCondition,
  normalizeAssetGroup,
} from '@/lib/simasetCore';
import {
  computeGeometryMetrics,
  getGarutDistrictBoundaryZones,
} from '@/lib/simasetGeo';

export type MapBaseLayer = 'satellite' | 'street';

export type GeometryEditorMode = AssetGeometryType | null;

function toLatLngPair(coord: unknown): [number, number] | null {
  if (!Array.isArray(coord) || coord.length < 2) return null;
  const lng = Number(coord[0]);
  const lat = Number(coord[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return [lat, lng] as [number, number];
}

function geoToLineCoords(coords: unknown): [number, number][] {
  if (!Array.isArray(coords)) return [];
  return coords.map(toLatLngPair).filter((p): p is [number, number] => p !== null);
}

function geoToMultiLineCoords(coords: unknown): [number, number][][] {
  if (!Array.isArray(coords)) return [];
  return coords.map(geoToLineCoords).filter((l) => l.length >= 2);
}

function geoToPolygonCoords(coords: unknown): [number, number][][] {
  if (!Array.isArray(coords)) return [];
  return coords.map(geoToLineCoords).filter((r) => r.length >= 3);
}

function geoToMultiPolygonCoords(coords: unknown): [number, number][][][] {
  if (!Array.isArray(coords)) return [];
  return coords.map(geoToPolygonCoords).filter((p) => p.length >= 1);
}

function assetConditionColor(cond?: string | null): string {
  return ASSET_CONDITION_META[normalizeAssetCondition(cond)].color;
}

function FitData({
  assets,
  incidents,
  cameras,
  skipAutoFit,
}: {
  assets: CommandCenterAssetRecord[];
  incidents: CommandCenterIncidentRecord[];
  cameras: CommandCenterCameraRecord[];
  skipAutoFit?: boolean;
}) {
  const map = useMap();
  const hasFittedRef = useRef(false);

  useEffect(() => {
    if (skipAutoFit || hasFittedRef.current) return;
    const points: [number, number][] = [
      ...assets
        .filter((a) => Number.isFinite(a.latitude) && Number.isFinite(a.longitude))
        .map((a) => [a.latitude, a.longitude] as [number, number]),
      ...incidents
        .filter((i) => typeof i.latitude === 'number' && typeof i.longitude === 'number')
        .map((i) => [i.latitude as number, i.longitude as number] as [number, number]),
      ...cameras
        .filter((c) => typeof c.latitude === 'number' && typeof c.longitude === 'number')
        .map((c) => [c.latitude as number, c.longitude as number] as [number, number]),
    ];
    if (points.length > 0) {
      map.fitBounds(L.latLngBounds(points).pad(0.18), { maxZoom: 14 });
      hasFittedRef.current = true;
    }
  }, [assets, incidents, cameras, map, skipAutoFit]);

  return null;
}

function FlyToTarget({ target }: { target?: { lat: number; lng: number; zoom?: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    map.flyTo([target.lat, target.lng], target.zoom ?? 15, { duration: 0.65 });
  }, [target, map]);
  return null;
}

function buildAssetPopupElement(
  a: CommandCenterAssetRecord,
  onSelectAsset?: (asset: CommandCenterAssetRecord) => void
): HTMLElement {
  const groupCode = normalizeAssetGroup(a.asset_group, a.asset_type);
  const groupLabel = ASSET_GROUP_META[groupCode].shortLabel;

  const popupEl = document.createElement('div');
  popupEl.className = 'space-y-1.5 text-xs min-w-[200px]';

  const codeP = document.createElement('p');
  codeP.style.cssText = 'font-family:monospace;font-size:10px;font-weight:700;color:#0F4C81;margin:0;';
  codeP.textContent = a.asset_code || a.id;

  const nameP = document.createElement('p');
  nameP.style.cssText = 'font-weight:800;color:#0f172a;margin:0;';
  nameP.textContent = a.name;

  const metaP = document.createElement('p');
  metaP.style.cssText = 'color:#475569;margin:0;';
  metaP.textContent = `${groupLabel} · ${a.asset_type} · ${normalizeAssetCondition(a.condition)}`;

  const locP = document.createElement('p');
  locP.style.cssText = 'color:#64748b;margin:0;';
  locP.textContent = `${a.district || 'Garut'}${a.village ? ` / ${a.village}` : ''}`;

  popupEl.append(codeP, nameP, metaP, locP);

  if (onSelectAsset) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Buka Detail Aset →';
    btn.style.cssText =
      'margin-top:6px;width:100%;padding:5px 8px;border-radius:6px;background:#0F4C81;color:#fff;font-weight:700;font-size:11px;border:none;cursor:pointer;';
    btn.onclick = () => onSelectAsset(a);
    popupEl.appendChild(btn);
  }
  return popupEl;
}

function ClusteredPointAssetsLayer({
  assets,
  enabled,
  onSelectAsset,
}: {
  assets: CommandCenterAssetRecord[];
  enabled: boolean;
  onSelectAsset?: (asset: CommandCenterAssetRecord) => void;
}) {
  const map = useMap();

  useEffect(() => {
    if (!enabled) return;

    const layerGroup = L.layerGroup().addTo(map);
    const pointList = assets.filter((a) => {
      const geoType = a.geometry_type || a.geojson?.type || 'Point';
      return geoType === 'Point' && Number.isFinite(a.latitude) && Number.isFinite(a.longitude);
    });

    const renderClusters = () => {
      layerGroup.clearLayers();
      const zoom = map.getZoom();
      const disableGrouping = zoom >= 16;
      const cellSizePx = 48;
      const buckets = new Map<string, CommandCenterAssetRecord[]>();

      for (const a of pointList) {
        if (disableGrouping) {
          buckets.set(a.id, [a]);
          continue;
        }
        const pt = map.latLngToLayerPoint([a.latitude, a.longitude]);
        const key = `${Math.floor(pt.x / cellSizePx)}:${Math.floor(pt.y / cellSizePx)}`;
        const existing = buckets.get(key);
        if (existing) existing.push(a);
        else buckets.set(key, [a]);
      }

      for (const group of Array.from(buckets.values())) {
        if (group.length === 1) {
          const a = group[0];
          const color = assetConditionColor(a.condition);
          const icon = L.divIcon({
            className: 'simaset-point-pin',
            html: `<div style="width:16px;height:16px;border-radius:9999px;background:${color};border:2px solid #071326;box-shadow:0 2px 6px rgba(0,0,0,.45);"></div>`,
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          });
          const marker = L.marker([a.latitude, a.longitude], { icon });
          marker.bindPopup(buildAssetPopupElement(a, onSelectAsset));
          layerGroup.addLayer(marker);
          continue;
        }

        const avgLat = group.reduce((acc, item) => acc + item.latitude, 0) / group.length;
        const avgLng = group.reduce((acc, item) => acc + item.longitude, 0) / group.length;
        const tier =
          group.length < 10
            ? 'marker-cluster-small'
            : group.length < 50
              ? 'marker-cluster-medium'
              : 'marker-cluster-large';

        const clusterIcon = L.divIcon({
          className: `marker-cluster ${tier}`,
          html: `<div><span>${group.length}</span></div>`,
          iconSize: [40, 40],
          iconAnchor: [20, 20],
        });

        const clusterMarker = L.marker([avgLat, avgLng], { icon: clusterIcon });
        clusterMarker.on('click', () => {
          const bounds = L.latLngBounds(group.map((g) => [g.latitude, g.longitude] as [number, number]));
          if (bounds.isValid() && !bounds.getNorthEast().equals(bounds.getSouthWest())) {
            map.fitBounds(bounds.pad(0.25), { maxZoom: 17 });
          } else {
            map.setView([avgLat, avgLng], Math.min(17, zoom + 2));
          }
        });
        layerGroup.addLayer(clusterMarker);
      }
    };

    renderClusters();
    map.on('zoomend moveend', renderClusters);

    return () => {
      map.off('zoomend moveend', renderClusters);
      map.removeLayer(layerGroup);
    };
  }, [assets, enabled, map, onSelectAsset]);

  return null;
}

function DrawClickCapture({
  active,
  onAddVertex,
}: {
  active: boolean;
  onAddVertex: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (!active) return;
      onAddVertex(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

export default function InfrastructureLeafletMap({
  assets,
  incidents,
  cameras = [],
  showAssets = true,
  showIncidents = true,
  showCameras = true,
  showBoundaries = false,
  enableClustering = true,
  proximityAlerts = [],
  heightClass = 'h-[580px]',
  flyTarget,
  onSelectAsset,
  onSelectIncident,
  onSelectCamera,
  editingMode = null,
  draftGeometry = null,
  onSaveDraftGeometry,
  onCancelEditing,
}: {
  assets: CommandCenterAssetRecord[];
  incidents: CommandCenterIncidentRecord[];
  cameras?: CommandCenterCameraRecord[];
  showAssets?: boolean;
  showIncidents?: boolean;
  showCameras?: boolean;
  showBoundaries?: boolean;
  enableClustering?: boolean;
  proximityAlerts?: SimasetProximityAlert[];
  heightClass?: string;
  flyTarget?: { lat: number; lng: number; zoom?: number } | null;
  onSelectAsset?: (asset: CommandCenterAssetRecord) => void;
  onSelectIncident?: (incident: CommandCenterIncidentRecord) => void;
  onSelectCamera?: (camera: CommandCenterCameraRecord) => void;
  editingMode?: GeometryEditorMode;
  draftGeometry?: GeoJsonGeometry | null;
  onSaveDraftGeometry?: (geojson: GeoJsonGeometry) => void;
  onCancelEditing?: () => void;
}) {
  const [baseLayer, setBaseLayer] = useState<MapBaseLayer>('satellite');
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [localBoundaries, setLocalBoundaries] = useState(showBoundaries);
  const [localCluster, setLocalCluster] = useState(enableClustering);

  // Interactive geometry editor vertex list [lat, lng][]
  const [draftVertices, setDraftVertices] = useState<[number, number][]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!editingMode) {
        setDraftVertices([]);
        return;
      }
      if (!draftGeometry) {
        setDraftVertices([]);
        return;
      }
      if (draftGeometry.type === 'Point') {
        const pt = toLatLngPair(draftGeometry.coordinates);
        setDraftVertices(pt ? [pt] : []);
      } else if (draftGeometry.type === 'LineString') {
        setDraftVertices(geoToLineCoords(draftGeometry.coordinates));
      } else if (draftGeometry.type === 'MultiLineString') {
        const multi = geoToMultiLineCoords(draftGeometry.coordinates);
        setDraftVertices(multi[0] || []);
      } else if (draftGeometry.type === 'Polygon') {
        const rings = geoToPolygonCoords(draftGeometry.coordinates);
        const outer = rings[0] || [];
        if (
          outer.length >= 2 &&
          outer[0][0] === outer[outer.length - 1][0] &&
          outer[0][1] === outer[outer.length - 1][1]
        ) {
          setDraftVertices(outer.slice(0, -1));
        } else {
          setDraftVertices(outer);
        }
      } else if (draftGeometry.type === 'MultiPolygon') {
        const polys = geoToMultiPolygonCoords(draftGeometry.coordinates);
        const outer = polys[0]?.[0] || [];
        setDraftVertices(outer.length >= 2 ? outer.slice(0, -1) : outer);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [editingMode, draftGeometry]);

  const draftGeoJson: GeoJsonGeometry | null = useMemo(() => {
    if (!editingMode || draftVertices.length === 0) return null;
    const lngLat = draftVertices.map(([lat, lng]) => [lng, lat] as [number, number]);
    if (editingMode === 'Point') {
      return { type: 'Point', coordinates: lngLat[0] };
    }
    if (editingMode === 'LineString' || editingMode === 'MultiLineString') {
      if (lngLat.length < 2) return null;
      return editingMode === 'MultiLineString'
        ? { type: 'MultiLineString', coordinates: [lngLat] }
        : { type: 'LineString', coordinates: lngLat };
    }
    if (lngLat.length < 3) return null;
    const closed = [...lngLat, lngLat[0]];
    return editingMode === 'MultiPolygon'
      ? { type: 'MultiPolygon', coordinates: [[closed]] }
      : { type: 'Polygon', coordinates: [closed] };
  }, [editingMode, draftVertices]);

  const draftMetrics = useMemo(
    () => (draftGeoJson ? computeGeometryMetrics(draftGeoJson) : { length_m: 0, area_m2: 0 }),
    [draftGeoJson]
  );

  const boundaryZones = useMemo(
    () => (showBoundaries || localBoundaries ? getGarutDistrictBoundaryZones() : []),
    [showBoundaries, localBoundaries]
  );

  const handleAddVertex = (lat: number, lng: number) => {
    if (!editingMode) return;
    if (editingMode === 'Point') {
      setDraftVertices([[lat, lng]]);
    } else {
      setDraftVertices((prev) => [...prev, [lat, lng]]);
    }
  };

  const vertexIcon = useMemo(
    () =>
      L.divIcon({
        className: 'simaset-edit-vertex',
        html: '<div style="width:14px;height:14px;border-radius:9999px;background:#F4B400;border:2px solid #071326;cursor:move;box-shadow:0 1px 4px rgba(0,0,0,.6);"></div>',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      }),
    []
  );

  const pointAssets = useMemo(
    () =>
      assets.filter((a) => {
        const gType = a.geometry_type || a.geojson?.type || 'Point';
        return gType === 'Point' && Number.isFinite(a.latitude) && Number.isFinite(a.longitude);
      }),
    [assets]
  );

  const vectorAssets = useMemo(
    () =>
      assets.filter((a) => {
        const gType = a.geometry_type || a.geojson?.type || 'Point';
        return gType !== 'Point' && a.geojson?.coordinates;
      }),
    [assets]
  );

  return (
    <div className="relative w-full">
      {/* Top-Right Map Basemap & Overlay Controls */}
      <div className="absolute right-3 top-3 z-[450] flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)]/95 p-1 shadow-md backdrop-blur">
          <button
            type="button"
            onClick={() => setBaseLayer('satellite')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
              baseLayer === 'satellite'
                ? 'bg-[#0F4C81] text-white'
                : 'text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]'
            }`}
          >
            Satelit
          </button>
          <button
            type="button"
            onClick={() => setBaseLayer('street')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
              baseLayer === 'street'
                ? 'bg-[#0F4C81] text-white'
                : 'text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]'
            }`}
          >
            Peta Jalan
          </button>
          <button
            type="button"
            onClick={() => setShowLayerMenu((v) => !v)}
            title="Kontrol Overlay Peta"
            className={`grid h-6 w-6 place-items-center rounded-md transition ${
              showLayerMenu
                ? 'bg-[#F4B400] text-[#071326]'
                : 'text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]'
            }`}
          >
            <Layers size={13} />
          </button>
        </div>

        {showLayerMenu && (
          <div className="w-48 space-y-1.5 rounded-lg border border-[var(--cc-border-strong)] bg-[var(--cc-surface)]/95 p-2.5 text-[11px] shadow-xl backdrop-blur">
            <label className="flex cursor-pointer items-center justify-between gap-2 text-[var(--cc-text)]">
              <span>Cluster Marker Point</span>
              <input
                type="checkbox"
                checked={localCluster}
                onChange={(e) => setLocalCluster(e.target.checked)}
                className="accent-[#F4B400]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 text-[var(--cc-text)]">
              <span>Batas Wilayah Kecamatan</span>
              <input
                type="checkbox"
                checked={localBoundaries}
                onChange={(e) => setLocalBoundaries(e.target.checked)}
                className="accent-[#F4B400]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Interactive Geometry Editor Floating Toolbar */}
      {editingMode && (
        <div
          data-testid="simaset-geom-toolbar"
          className="absolute bottom-3 left-3 right-3 z-[450] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F4B400]/60 bg-[#071326]/95 px-3.5 py-2.5 text-xs text-white shadow-2xl backdrop-blur"
        >
          <div className="space-y-0.5">
            <p className="font-extrabold text-[#F4B400]">
              Mode Editor Geometri: {editingMode} ({draftVertices.length} vertex)
            </p>
            <p className="text-[11px] text-slate-300">
              Klik peta untuk menambah vertex · Geser titik kuning untuk memindah · Klik titik kuning untuk menghapus vertex
              {draftGeoJson && (
                <span className="ml-2 font-mono text-sky-300">
                  {draftMetrics.area_m2 > 0
                    ? `Luas: ${draftMetrics.area_m2.toLocaleString('id-ID')} m2`
                    : draftMetrics.length_m > 0
                      ? `Panjang: ${draftMetrics.length_m.toLocaleString('id-ID')} m`
                      : ''}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDraftVertices((prev) => prev.slice(0, -1))}
              disabled={draftVertices.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white/10 disabled:opacity-40"
            >
              <RotateCcw size={12} /> Undo
            </button>
            <button
              type="button"
              onClick={() => setDraftVertices([])}
              disabled={draftVertices.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white/10 disabled:opacity-40"
            >
              <Trash2 size={12} /> Bersihkan
            </button>
            {onCancelEditing && (
              <button
                type="button"
                onClick={onCancelEditing}
                className="inline-flex items-center gap-1 rounded-lg border border-white/25 px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/10"
              >
                <X size={12} /> Batal
              </button>
            )}
            <button
              type="button"
              data-testid="simaset-save-geom-btn"
              disabled={!draftGeoJson}
              onClick={() => draftGeoJson && onSaveDraftGeometry?.(draftGeoJson)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F4B400] px-3 py-1.5 text-[11px] font-extrabold text-[#071326] hover:bg-[#D99F00] disabled:opacity-40"
            >
              <Check size={13} /> Gunakan Geometri
            </button>
          </div>
        </div>
      )}

      <MapContainer
        center={[-7.214, 107.906]}
        zoom={11}
        scrollWheelZoom
        className={`${heightClass} w-full bg-[#070D19] ${editingMode ? 'cursor-crosshair' : ''}`}
      >
        {baseLayer === 'satellite' ? (
          <>
            <TileLayer
              attribution="&copy; Esri, Maxar, Earthstar Geographics"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
            <TileLayer
              attribution="&copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
          </>
        ) : (
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
        )}

        <FitData
          assets={assets}
          incidents={incidents}
          cameras={cameras}
          skipAutoFit={Boolean(editingMode)}
        />
        <FlyToTarget target={flyTarget} />
        <DrawClickCapture active={Boolean(editingMode)} onAddVertex={handleAddVertex} />

        {/* Administrative District Boundaries Overlay */}
        {boundaryZones.map((zone) => (
          <Polygon
            key={`bound-${zone.uptId}`}
            positions={zone.polygon}
            pathOptions={{
              color: '#38BDF8',
              weight: 1.5,
              dashArray: '4 4',
              fillColor: '#0F4C81',
              fillOpacity: 0.08,
            }}
          >
            <LeafletTooltip sticky>Kec. {zone.kecamatan}</LeafletTooltip>
          </Polygon>
        ))}

        {/* Clustered Point Assets Layer */}
        <ClusteredPointAssetsLayer
          assets={pointAssets}
          enabled={showAssets && localCluster}
          onSelectAsset={onSelectAsset}
        />

        {/* Non-clustered fallback for Point Assets when clustering disabled */}
        {showAssets &&
          !localCluster &&
          pointAssets.map((a) => {
            const color = assetConditionColor(a.condition);
            return (
              <CircleMarker
                key={`asset-pt-${a.id}`}
                center={[a.latitude, a.longitude]}
                radius={7}
                pathOptions={{ color: '#071326', fillColor: color, fillOpacity: 0.92, weight: 2 }}
              >
                <Popup>
                  <div className="space-y-1 text-xs">
                    <p className="font-mono text-[10px] font-bold text-[#0F4C81]">
                      {a.asset_code || a.id}
                    </p>
                    <p className="font-bold text-slate-900">{a.name}</p>
                    <p className="text-slate-600">
                      {a.asset_type} · {normalizeAssetCondition(a.condition)}
                    </p>
                    {onSelectAsset && (
                      <button
                        type="button"
                        onClick={() => onSelectAsset(a)}
                        className="mt-1 w-full rounded bg-[#0F4C81] px-2 py-1 text-[11px] font-bold text-white"
                      >
                        Buka Detail Aset
                      </button>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

        {/* Vector Assets: LineString, MultiLineString, Polygon, MultiPolygon */}
        {showAssets &&
          vectorAssets.map((a) => {
            const color = assetConditionColor(a.condition);
            const geoType = a.geometry_type || a.geojson?.type;
            const coords = a.geojson?.coordinates;

            const renderPopup = () => (
              <Popup>
                <div className="min-w-[200px] space-y-1 text-xs">
                  <p className="font-mono text-[10px] font-bold text-[#0F4C81]">
                    {a.asset_code || a.id}
                  </p>
                  <p className="font-extrabold text-slate-900">{a.name}</p>
                  <p className="text-slate-600">
                    {ASSET_GROUP_META[normalizeAssetGroup(a.asset_group, a.asset_type)].shortLabel}{' '}
                    · {normalizeAssetCondition(a.condition)}
                  </p>
                  <p className="text-slate-500">
                    {a.district || 'Garut'}
                    {a.length_m ? ` · ${Math.round(a.length_m).toLocaleString('id-ID')} m` : ''}
                    {a.area_m2 ? ` · ${Math.round(a.area_m2).toLocaleString('id-ID')} m2` : ''}
                  </p>
                  {onSelectAsset && (
                    <button
                      type="button"
                      onClick={() => onSelectAsset(a)}
                      className="mt-1 w-full rounded bg-[#0F4C81] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Buka Detail Aset →
                    </button>
                  )}
                </div>
              </Popup>
            );

            if (geoType === 'LineString') {
              const pts = geoToLineCoords(coords);
              if (pts.length < 2) return null;
              return (
                <Polyline
                  key={`vec-${a.id}`}
                  positions={pts}
                  pathOptions={{ color, weight: 5, opacity: 0.92 }}
                >
                  {renderPopup()}
                </Polyline>
              );
            }

            if (geoType === 'MultiLineString') {
              const lines = geoToMultiLineCoords(coords);
              if (lines.length === 0) return null;
              return (
                <Polyline
                  key={`vec-${a.id}`}
                  positions={lines}
                  pathOptions={{ color, weight: 5, opacity: 0.92 }}
                >
                  {renderPopup()}
                </Polyline>
              );
            }

            if (geoType === 'Polygon') {
              const rings = geoToPolygonCoords(coords);
              if (rings.length === 0) return null;
              return (
                <Polygon
                  key={`vec-${a.id}`}
                  positions={rings}
                  pathOptions={{ color, fillColor: color, fillOpacity: 0.3, weight: 3 }}
                >
                  {renderPopup()}
                </Polygon>
              );
            }

            if (geoType === 'MultiPolygon') {
              const polys = geoToMultiPolygonCoords(coords);
              if (polys.length === 0) return null;
              return (
                <Polygon
                  key={`vec-${a.id}`}
                  positions={polys}
                  pathOptions={{ color, fillColor: color, fillOpacity: 0.3, weight: 3 }}
                >
                  {renderPopup()}
                </Polygon>
              );
            }

            return null;
          })}

        {/* Spatial Proximity Connectors between Incidents and Nearby Assets */}
        {proximityAlerts.map((alert) => {
          const inc = incidents.find((i) => i.id === alert.incident_id);
          const asset = assets.find((a) => a.id === alert.asset_id);
          if (
            !inc ||
            !asset ||
            typeof inc.latitude !== 'number' ||
            typeof inc.longitude !== 'number'
          ) {
            return null;
          }
          return (
            <Polyline
              key={`prox-${alert.incident_id}-${alert.asset_id}`}
              positions={[
                [inc.latitude, inc.longitude] as [number, number],
                [asset.latitude, asset.longitude] as [number, number],
              ]}
              pathOptions={{ color: '#F97316', weight: 2, dashArray: '6 4', opacity: 0.9 }}
            >
              <LeafletTooltip sticky>
                Jarak {alert.distance_m} m ke {alert.asset_code}
              </LeafletTooltip>
            </Polyline>
          );
        })}

        {/* Interactive Draft Geometry & Editable Vertices */}
        {editingMode && draftVertices.length >= 2 && (editingMode === 'LineString' || editingMode === 'MultiLineString') && (
          <Polyline
            positions={draftVertices}
            pathOptions={{ color: '#F4B400', weight: 4, dashArray: '6 4' }}
          />
        )}
        {editingMode && draftVertices.length >= 3 && (editingMode === 'Polygon' || editingMode === 'MultiPolygon') && (
          <Polygon
            positions={draftVertices}
            pathOptions={{ color: '#F4B400', fillColor: '#F4B400', fillOpacity: 0.25, weight: 3 }}
          />
        )}
        {editingMode &&
          draftVertices.map((pos, index) => (
            <Marker
              key={`draft-v-${index}-${pos[0]}-${pos[1]}`}
              position={pos}
              icon={vertexIcon}
              draggable
              eventHandlers={{
                dragend: (e) => {
                  const ll = (e.target as L.Marker).getLatLng();
                  setDraftVertices((prev) =>
                    prev.map((item, i) =>
                      i === index
                        ? [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))]
                        : item
                    )
                  );
                },
                click: () => {
                  if (editingMode !== 'Point') {
                    setDraftVertices((prev) => prev.filter((_, i) => i !== index));
                  }
                },
              }}
            />
          ))}

        {/* Incident Reports Overlay */}
        {(showIncidents ? incidents : []).map((i) =>
          typeof i.latitude === 'number' && typeof i.longitude === 'number' ? (
            <CircleMarker
              key={`inc-${i.id}`}
              center={[i.latitude, i.longitude]}
              radius={8}
              pathOptions={{
                color:
                  i.priority === 'KRITIS'
                    ? '#EF4444'
                    : i.priority === 'TINGGI'
                      ? '#F59E0B'
                      : '#10B981',
                fillColor:
                  i.priority === 'KRITIS'
                    ? '#EF4444'
                    : i.priority === 'TINGGI'
                      ? '#F59E0B'
                      : '#10B981',
                fillOpacity: 0.88,
                weight: 2,
              }}
            >
              <Popup>
                <div className="space-y-1 text-xs min-w-[180px]">
                  <p className="font-mono font-bold text-slate-900">{i.ticket_number}</p>
                  <p className="font-semibold text-slate-800">{i.title}</p>
                  <p className="text-slate-600">
                    {i.status} · {i.priority}
                  </p>
                  <p className="text-slate-500">{i.address}</p>
                  {onSelectIncident && (
                    <button
                      type="button"
                      onClick={() => onSelectIncident(i)}
                      className="mt-1 w-full rounded bg-[#0F4C81] px-2 py-1 text-[11px] font-bold text-white"
                    >
                      Buka Kendali Tiket →
                    </button>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          ) : null
        )}

        {/* CCTV Cameras Overlay */}
        {(showCameras ? cameras : []).map((c) =>
          typeof c.latitude === 'number' && typeof c.longitude === 'number' ? (
            <CircleMarker
              key={`cam-${c.id}`}
              center={[c.latitude, c.longitude]}
              radius={7}
              pathOptions={{
                color: '#A855F7',
                fillColor: c.status === 'ONLINE' ? '#A855F7' : '#64748B',
                fillOpacity: 0.9,
                weight: 2,
              }}
            >
              <Popup>
                <div className="space-y-1 text-xs min-w-[180px]">
                  <p className="font-bold text-slate-900">{c.name}</p>
                  <p className="text-slate-600">
                    {c.provider} · {c.status}
                  </p>
                  <p className="text-slate-500">{c.address || c.district || 'Kabupaten Garut'}</p>
                  {onSelectCamera && (
                    <button
                      type="button"
                      onClick={() => onSelectCamera(c)}
                      className="mt-1 w-full rounded bg-[#0F4C81] px-2 py-1 text-[11px] font-bold text-white"
                    >
                      Buka Feed Kamera →
                    </button>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          ) : null
        )}
      </MapContainer>
    </div>
  );
}
