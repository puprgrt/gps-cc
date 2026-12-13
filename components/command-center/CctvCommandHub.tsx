'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Camera,
  CheckCircle2,
  Grid2x2,
  Grid3x3,
  LayoutGrid,
  MapPin,
  Maximize2,
  Plus,
  Search,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import type { CommandCenterCameraRecord } from '@/lib/commandCenterAnalytics';
import { CommandCenterShell } from '@/components/command-center/CommandCenterShell';
import {
  CcEmptyState,
  CcMetricCard,
  CcPanel,
  CcStatusBadge,
  formatDateTime,
  formatNumber,
} from '@/components/command-center/CommandCenterPrimitives';
import { useCommandCenterData } from '@/components/command-center/useCommandCenterData';
import { motion } from 'motion/react';
import { AnimatedDialog } from '@/components/ui/animated-dialog';
import { StaggerGroup, StaggerItem, useMotionPreferences } from '@/components/motion';
import { MOTION_EASE, REDUCED_MOTION_TRANSITION } from '@/lib/motion/tokens';

const InfrastructureLeafletMap = dynamic(
  () => import('@/components/command-center/InfrastructureLeafletMap'),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[340px] place-items-center rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] text-xs text-[var(--cc-text-muted)]">
        Memuat Peta Lokasi CCTV Garut…
      </div>
    ),
  }
);

type GridDensity = '2x' | '3x' | '4x';

const GRID_CLASS: Record<GridDensity, string> = {
  '2x': 'grid-cols-1 md:grid-cols-2',
  '3x': 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
  '4x': 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4',
};

function CameraViewport({ camera }: { camera: CommandCenterCameraRecord }) {
  const rawUrl = (camera.playback_url || '').trim();
  const streamType = (camera.stream_type || 'HLS').toUpperCase();

  if (!rawUrl) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-lg border border-dashed border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-4 text-center text-xs text-[var(--cc-text-muted)]">
        <Video size={22} className="mb-1.5 text-[var(--cc-text-faint)]" />
        <span>URL stream belum dikonfigurasi</span>
        {camera.address && (
          <span className="mt-1 text-[11px] text-[var(--cc-text-faint)]">{camera.address}</span>
        )}
      </div>
    );
  }

  const proxiedUrl = rawUrl.startsWith('http')
    ? `/api/command-center/cctv-proxy?url=${encodeURIComponent(rawUrl)}`
    : rawUrl;

  if (streamType === 'MJPEG' || streamType === 'SNAPSHOT') {
    return (
      <div className="aspect-video w-full overflow-hidden rounded-lg border border-[var(--cc-border)] bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={proxiedUrl}
          alt={camera.name}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="aspect-video w-full overflow-hidden rounded-lg border border-[var(--cc-border)] bg-black">
      <video
        src={proxiedUrl}
        controls
        muted
        playsInline
        preload="metadata"
        className="h-full w-full object-cover"
      />
    </div>
  );
}

export default function CctvCommandHub() {
  const { data, error, refreshing, lastUpdated, reload, setError } = useCommandCenterData({
    refreshIntervalMs: 30000,
  });
  const { isMinimal } = useMotionPreferences();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [gridDensity, setGridDensity] = useState<GridDensity>('3x');
  const [focusCamera, setFocusCamera] = useState<CommandCenterCameraRecord | null>(null);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);

  // Camera registration modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [camName, setCamName] = useState('');
  const [camProvider, setCamProvider] = useState('DISHUB');
  const [camStreamType, setCamStreamType] = useState('HLS');
  const [camStatus, setCamStatus] = useState('ONLINE');
  const [camDistrict, setCamDistrict] = useState('');
  const [camAddress, setCamAddress] = useState('');
  const [camPlaybackUrl, setCamPlaybackUrl] = useState('');
  const [camLat, setCamLat] = useState('');
  const [camLng, setCamLng] = useState('');
  const [savingCamera, setSavingCamera] = useState(false);

  const filteredCameras = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.cameras.filter((cam) => {
      if (statusFilter !== 'ALL' && cam.status.toUpperCase() !== statusFilter) return false;
      if (!q) return true;
      return [cam.name, cam.provider, cam.district, cam.address, cam.status]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [data.cameras, query, statusFilter]);

  const onlineCount = data.cameras.filter((c) => c.status.toUpperCase() === 'ONLINE').length;
  const offlineCount = data.cameras.filter((c) => c.status.toUpperCase() !== 'ONLINE').length;
  const geotaggedCount = data.cameras.filter(
    (c) => typeof c.latitude === 'number' && typeof c.longitude === 'number'
  ).length;

  async function handleSaveCamera(e: React.FormEvent) {
    e.preventDefault();
    if (!camName.trim()) return;
    setSavingCamera(true);
    setError(null);
    try {
      const res = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPSERT_CAMERA',
          name: camName.trim(),
          provider: camProvider,
          stream_type: camStreamType,
          status: camStatus,
          district: camDistrict || null,
          address: camAddress.trim() || null,
          playback_url: camPlaybackUrl.trim() || null,
          latitude: camLat ? Number(camLat) : undefined,
          longitude: camLng ? Number(camLng) : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal mendaftarkan kamera CCTV.');
      }
      setShowAddModal(false);
      setCamName('');
      setCamAddress('');
      setCamPlaybackUrl('');
      setCamLat('');
      setCamLng('');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kamera.');
    } finally {
      setSavingCamera(false);
    }
  }

  return (
    <CommandCenterShell
      title="Pusat CCTV & Pengawasan Ruas Infrastruktur"
      subtitle="Peta sebaran kamera CCTV real-time, dinding pantau multi-kamera (2x/3x/4x), dan registrasi endpoint stream Dishub / PUPR Kabupaten Garut."
      dataSource={data.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => void reload()}
    >
      <div className="space-y-4">
        <StaggerGroup className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StaggerItem>
            <CcMetricCard
              label="Total Kamera"
              value={formatNumber(data.cameras.length)}
              helper="Terdaftar di basis data Command Center"
              tone="blue"
              icon={<Camera size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Kamera Online"
              value={formatNumber(onlineCount)}
              helper="Status aktif memancarkan feed"
              tone="green"
              icon={<CheckCircle2 size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Offline / Pemeliharaan"
              value={formatNumber(offlineCount)}
              helper="Memerlukan pengecekan jaringan"
              tone="red"
              icon={<WifiOff size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Terpetakan di GIS"
              value={formatNumber(geotaggedCount)}
              helper="Titik kamera dengan koordinat peta"
              tone="gold"
              icon={<MapPin size={18} />}
            />
          </StaggerItem>
        </StaggerGroup>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-red)]"
          >
            {error}
          </div>
        )}

        {/* Integrated GIS Camera Map */}
        <CcPanel
          title="Peta Lokasi Kamera CCTV Terintegrasi"
          description="Klik titik kamera ungu pada peta untuk membuka popup info atau tombol Fokus Peta pada kartu CCTV di bawah."
        >
          <div className="overflow-hidden rounded-xl border border-[var(--cc-border)]">
            <InfrastructureLeafletMap
              assets={[]}
              incidents={[]}
              cameras={filteredCameras}
              showAssets={false}
              showIncidents={false}
              showCameras={true}
              heightClass="h-[340px]"
              flyTarget={flyTarget}
              onSelectCamera={(cam) => setFocusCamera(cam)}
            />
          </div>
        </CcPanel>

        <CcPanel
          title="Dinding Pantau CCTV"
          description="Menampilkan status kamera aktual beserta kontrol fokus peta dan tampilan layar penuh."
          action={
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              data-testid="cc-add-camera-btn"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-3 py-1.5 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00]"
            >
              <Plus size={14} /> Daftarkan Kamera
            </button>
          }
        >
          {/* Toolbar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-1.5">
                <Search size={14} className="text-[var(--cc-text-faint)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama kamera atau kecamatan…"
                  className="w-52 bg-transparent text-xs text-[var(--cc-text)] outline-none placeholder:text-[var(--cc-text-faint)]"
                />
              </label>

              <select
                aria-label="Filter status kamera"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
              >
                <option value="ALL">Semua Status</option>
                <option value="ONLINE">ONLINE</option>
                <option value="OFFLINE">OFFLINE</option>
                <option value="MAINTENANCE">MAINTENANCE</option>
              </select>
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-1">
              {(
                [
                  { id: '2x', label: '2x', icon: Grid2x2 },
                  { id: '3x', label: '3x', icon: Grid3x3 },
                  { id: '4x', label: '4x', icon: LayoutGrid },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = gridDensity === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGridDensity(item.id)}
                    className={`relative inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'text-white'
                        : 'text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="cctv-grid-pill"
                        transition={isMinimal ? REDUCED_MOTION_TRANSITION : { duration: 0.24, ease: MOTION_EASE.springSnappy }}
                        className="absolute inset-0 rounded-md bg-[#0F4C81]"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1">
                      <Icon size={13} />
                      <span>{item.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {filteredCameras.length > 0 ? (
            <div className={`grid gap-4 ${GRID_CLASS[gridDensity]}`}>
              {filteredCameras.map((cam) => (
                <article
                  key={cam.id}
                  className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3 transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[var(--cc-border-strong)] hover:shadow-md"
                >
                  <CameraViewport camera={cam} />
                  <div className="mt-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[var(--cc-text)]">
                        {cam.name}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--cc-text-muted)]">
                        {cam.provider} · {cam.district || 'Kab. Garut'}
                        {cam.stream_type ? ` · ${cam.stream_type}` : ''}
                      </p>
                    </div>
                    <CcStatusBadge status={cam.status} />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--cc-border)] pt-2 text-[11px] text-[var(--cc-text-faint)]">
                    <span className="truncate">{cam.address || 'Koordinat / lokasi umum'}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {typeof cam.latitude === 'number' && typeof cam.longitude === 'number' && (
                        <button
                          type="button"
                          onClick={() =>
                            setFlyTarget({
                              lat: cam.latitude as number,
                              lng: cam.longitude as number,
                              zoom: 16,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2 py-1 text-[11px] font-bold text-[var(--cc-pupr-sky)] hover:border-[#F4B400]"
                        >
                          <MapPin size={11} /> Peta
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setFocusCamera(cam)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2 py-1 text-[11px] font-bold text-[#F4B400] hover:border-[#F4B400]"
                      >
                        <Maximize2 size={11} /> Fokus
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <CcEmptyState
              icon={<Camera size={22} />}
              title="Belum ada feed CCTV terdaftar"
              description="Daftarkan endpoint stream resmi (HLS / MJPEG / Snapshot) dari Dishub, Dinas PUPR, atau CCTV ruas jalan agar tampil di dinding pantau."
              action={
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] hover:bg-[#D99F00]"
                >
                  <Plus size={14} /> Daftarkan Kamera Pertama
                </button>
              }
            />
          )}
        </CcPanel>
      </div>

      {/* Camera Focus Lightbox Modal */}
      <AnimatedDialog
        open={Boolean(focusCamera)}
        onClose={() => setFocusCamera(null)}
        ariaLabel={focusCamera ? `Fokus Kamera ${focusCamera.name}` : 'Fokus Kamera'}
        className="max-w-[900px]"
        zIndexClassName="z-[1000]"
      >
        {focusCamera && (
          <div className="my-auto w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] p-4 sm:p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--cc-text)]">
                  {focusCamera.name}
                </h3>
                <p className="text-xs text-[var(--cc-text-muted)]">
                  {focusCamera.provider} · {focusCamera.district || 'Garut'} · Terakhir diperiksa{' '}
                  {formatDateTime(focusCamera.last_checked_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <CcStatusBadge status={focusCamera.status} />
                <button
                  type="button"
                  onClick={() => setFocusCamera(null)}
                  aria-label="Tutup tampilan fokus"
                  className="rounded-lg border border-[var(--cc-border)] p-1.5 text-[var(--cc-text-muted)] hover:text-[var(--cc-text)] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <CameraViewport camera={focusCamera} />
          </div>
        )}
      </AnimatedDialog>

      {/* Camera Registration Modal */}
      <AnimatedDialog
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        ariaLabel="Daftarkan Kamera CCTV"
        className="max-w-[540px]"
        zIndexClassName="z-[1000]"
      >
        <form
          onSubmit={(e) => void handleSaveCamera(e)}
          className="my-auto w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] p-4 sm:p-5 shadow-2xl"
        >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--cc-text)]">
                Daftarkan Kamera CCTV
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Tutup form kamera"
                className="text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[var(--cc-text-muted)] sm:col-span-2">
                Nama Titik Kamera *
                <input
                  required
                  value={camName}
                  onChange={(e) => setCamName(e.target.value)}
                  placeholder="Contoh: Simpang Lima Tarogong"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Sumber / Provider
                <select
                  value={camProvider}
                  onChange={(e) => setCamProvider(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="DISHUB">DISHUB KAB. GARUT</option>
                  <option value="PUPR">PUPR GARUT</option>
                  <option value="DISKOMINFO">DISKOMINFO GARUT</option>
                  <option value="BALAI">BALAI / KEMENTERIAN PU</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Tipe Stream
                <select
                  value={camStreamType}
                  onChange={(e) => setCamStreamType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="HLS">HLS (.m3u8 / video)</option>
                  <option value="MP4">MP4 (Stream Langsung)</option>
                  <option value="MJPEG">MJPEG</option>
                  <option value="SNAPSHOT">SNAPSHOT GAMBAR</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Status Kamera
                <select
                  value={camStatus}
                  onChange={(e) => setCamStatus(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="ONLINE">ONLINE</option>
                  <option value="OFFLINE">OFFLINE</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Kecamatan
                <select
                  value={camDistrict}
                  onChange={(e) => setCamDistrict(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="">-- Pilih Kecamatan --</option>
                  {UPT_KECAMATAN_LIST.map((u) => (
                    <option key={u.uptId} value={u.kecamatan}>
                      {u.kecamatan}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)] sm:col-span-2">
                URL Stream / Playback (Opsional)
                <input
                  value={camPlaybackUrl}
                  onChange={(e) => setCamPlaybackUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 font-mono text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)] sm:col-span-2">
                Alamat / Patokan Lokasi
                <input
                  value={camAddress}
                  onChange={(e) => setCamAddress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Latitude (Opsional)
                <input
                  type="number"
                  step="any"
                  value={camLat}
                  onChange={(e) => setCamLat(e.target.value)}
                  placeholder="-7.214"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 font-mono text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Longitude (Opsional)
                <input
                  type="number"
                  step="any"
                  value={camLng}
                  onChange={(e) => setCamLng(e.target.value)}
                  placeholder="107.906"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 font-mono text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-[var(--cc-border)] px-3.5 py-2 text-xs font-bold text-[var(--cc-text-muted)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingCamera}
                className="rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] hover:bg-[#D99F00] disabled:opacity-50"
              >
                {savingCamera ? 'Menyimpan…' : 'Simpan Kamera'}
              </button>
            </div>
          </form>
      </AnimatedDialog>
    </CommandCenterShell>
  );
}
