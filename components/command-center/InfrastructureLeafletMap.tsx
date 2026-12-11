'use client';

import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {
  CommandCenterAssetRecord,
  CommandCenterCameraRecord,
  CommandCenterIncidentRecord,
} from '@/lib/commandCenterAnalytics';

export type MapBaseLayer = 'satellite' | 'street';

function FitData({
  assets,
  incidents,
  cameras,
}: {
  assets: CommandCenterAssetRecord[];
  incidents: CommandCenterIncidentRecord[];
  cameras: CommandCenterCameraRecord[];
}) {
  const map = useMap();

  useEffect(() => {
    const points: [number, number][] = [
      ...assets.map((a) => [a.latitude, a.longitude] as [number, number]),
      ...incidents
        .filter((i) => typeof i.latitude === 'number' && typeof i.longitude === 'number')
        .map((i) => [i.latitude as number, i.longitude as number] as [number, number]),
      ...cameras
        .filter((c) => typeof c.latitude === 'number' && typeof c.longitude === 'number')
        .map((c) => [c.latitude as number, c.longitude as number] as [number, number]),
    ];
    if (points.length > 0) {
      map.fitBounds(L.latLngBounds(points).pad(0.18), { maxZoom: 14 });
    }
  }, [assets, incidents, cameras, map]);

  return null;
}

function FlyToTarget({ target }: { target?: { lat: number; lng: number; zoom?: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    map.flyTo([target.lat, target.lng], target.zoom ?? 15, { duration: 0.7 });
  }, [target, map]);
  return null;
}

export default function InfrastructureLeafletMap({
  assets,
  incidents,
  cameras = [],
  showAssets = true,
  showIncidents = true,
  showCameras = true,
  heightClass = 'h-[580px]',
  flyTarget,
}: {
  assets: CommandCenterAssetRecord[];
  incidents: CommandCenterIncidentRecord[];
  cameras?: CommandCenterCameraRecord[];
  showAssets?: boolean;
  showIncidents?: boolean;
  showCameras?: boolean;
  heightClass?: string;
  flyTarget?: { lat: number; lng: number; zoom?: number } | null;
}) {
  const [baseLayer, setBaseLayer] = useState<MapBaseLayer>('satellite');

  return (
    <div className="relative w-full">
      <div className="absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)]/95 p-1 shadow-md backdrop-blur">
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
      </div>

      <MapContainer
        center={[-7.214, 107.906]}
        zoom={11}
        scrollWheelZoom
        className={`${heightClass} w-full bg-[#070D19]`}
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

        <FitData assets={assets} incidents={incidents} cameras={cameras} />
        <FlyToTarget target={flyTarget} />

        {(showAssets ? assets : []).map((a) => {
          const color =
            a.condition === 'CRITICAL' || a.condition === 'DAMAGED'
              ? '#EF4444'
              : a.condition === 'WARNING'
                ? '#F4B400'
                : '#38BDF8';
          return (
            <CircleMarker
              key={`asset-${a.id}`}
              center={[a.latitude, a.longitude]}
              radius={7}
              pathOptions={{ color, fillColor: color, fillOpacity: 0.9, weight: 2 }}
            >
              <Popup>
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-slate-900">{a.name}</p>
                  <p className="text-slate-600">
                    {a.asset_type} · Kondisi {a.condition}
                  </p>
                  <p className="text-slate-500">{a.address || a.district || 'Kabupaten Garut'}</p>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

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
                <div className="space-y-1 text-xs">
                  <p className="font-mono font-bold text-slate-900">{i.ticket_number}</p>
                  <p className="font-semibold text-slate-800">{i.title}</p>
                  <p className="text-slate-600">
                    {i.status} · {i.priority}
                  </p>
                  <p className="text-slate-500">{i.address}</p>
                </div>
              </Popup>
            </CircleMarker>
          ) : null
        )}

        {(showCameras ? cameras : []).map((c) =>
          typeof c.latitude === 'number' && typeof c.longitude === 'number' ? (
            <CircleMarker
              key={`cam-${c.id}`}
              center={[c.latitude, c.longitude]}
              radius={6}
              pathOptions={{
                color: '#A855F7',
                fillColor: c.status === 'ONLINE' ? '#A855F7' : '#64748B',
                fillOpacity: 0.9,
                weight: 2,
              }}
            >
              <Popup>
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-slate-900">{c.name}</p>
                  <p className="text-slate-600">
                    {c.provider} · {c.status}
                  </p>
                  <p className="text-slate-500">{c.address || c.district || 'Kabupaten Garut'}</p>
                </div>
              </Popup>
            </CircleMarker>
          ) : null
        )}
      </MapContainer>
    </div>
  );
}
