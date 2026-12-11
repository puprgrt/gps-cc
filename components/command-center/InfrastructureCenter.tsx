'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Building2,
  Camera,
  CheckCircle2,
  Layers3,
  MapPin,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import { filterMapPoints } from '@/lib/commandCenterAnalytics';
import { CommandCenterShell } from '@/components/command-center/CommandCenterShell';
import {
  CcMetricCard,
  CcPanel,
  formatNumber,
} from '@/components/command-center/CommandCenterPrimitives';
import { useCommandCenterData } from '@/components/command-center/useCommandCenterData';

const InfrastructureLeafletMap = dynamic(
  () => import('@/components/command-center/InfrastructureLeafletMap'),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[580px] place-items-center bg-[var(--cc-surface-2)] text-xs text-[var(--cc-text-muted)]">
        Menyiapkan peta satelit operasional…
      </div>
    ),
  }
);

export default function InfrastructureCenter() {
  const { data, error, refreshing, lastUpdated, reload, setError } = useCommandCenterData({
    refreshIntervalMs: 30000,
  });

  const [showAssets, setShowAssets] = useState(true);
  const [showIncidents, setShowIncidents] = useState(true);
  const [showCameras, setShowCameras] = useState(true);
  const [query, setQuery] = useState('');
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(
    null
  );

  // Asset registration modal
  const [showAssetModal, setShowAssetModal] = useState(false);
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState('JALAN');
  const [assetCondition, setAssetCondition] = useState('GOOD');
  const [assetDistrict, setAssetDistrict] = useState('');
  const [assetAddress, setAssetAddress] = useState('');
  const [assetLat, setAssetLat] = useState('');
  const [assetLng, setAssetLng] = useState('');
  const [savingAsset, setSavingAsset] = useState(false);

  const filtered = useMemo(
    () =>
      filterMapPoints({
        assets: data.assets,
        incidents: data.incidents,
        cameras: data.cameras,
        query,
        showAssets,
        showIncidents,
        showCameras,
      }),
    [data.assets, data.incidents, data.cameras, query, showAssets, showIncidents, showCameras]
  );

  const activeLayers = Number(showAssets) + Number(showIncidents) + Number(showCameras);

  async function handleSaveAsset(e: React.FormEvent) {
    e.preventDefault();
    const lat = Number(assetLat);
    const lng = Number(assetLng);
    if (!assetName.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)) return;

    setSavingAsset(true);
    setError(null);
    try {
      const res = await fetch('/api/command-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPSERT_ASSET',
          name: assetName.trim(),
          asset_type: assetType,
          condition: assetCondition,
          district: assetDistrict || null,
          address: assetAddress.trim() || null,
          latitude: lat,
          longitude: lng,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menyimpan aset infrastruktur.');
      }
      setShowAssetModal(false);
      setAssetName('');
      setAssetAddress('');
      setAssetLat('');
      setAssetLng('');
      setFlyTarget({ lat, lng, zoom: 15 });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan aset.');
    } finally {
      setSavingAsset(false);
    }
  }

  return (
    <CommandCenterShell
      title="Pusat Infrastruktur & WebGIS Kabupaten Garut"
      subtitle="Peta satelit interaktif aset jalan, jembatan, irigasi, titik pengaduan berkoordinat, serta titik CCTV terintegrasi."
      dataSource={data.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => void reload()}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <CcMetricCard
            label="Aset Terdaftar"
            value={formatNumber(data.assets.length)}
            helper="Infrastruktur berkoordinat valid"
            tone="blue"
            icon={<Building2 size={18} />}
          />
          <CcMetricCard
            label="Tiket Berkoordinat"
            value={formatNumber(data.stats.geotaggedCount)}
            helper="Pengaduan dengan lintang/bujur"
            tone="red"
            icon={<MapPin size={18} />}
          />
          <CcMetricCard
            label="Kamera Berkoordinat"
            value={formatNumber(
              data.cameras.filter(
                (c) => typeof c.latitude === 'number' && typeof c.longitude === 'number'
              ).length
            )}
            helper="Titik pengawasan CCTV"
            tone="gold"
            icon={<Camera size={18} />}
          />
          <CcMetricCard
            label="Layer Aktif"
            value={`${activeLayers} / 3`}
            helper="Aset · Pengaduan · CCTV"
            tone="green"
            icon={<Layers3 size={18} />}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-red)]"
          >
            {error}
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-12">
          <CcPanel
            title="Peta Operasional WebGIS"
            description={`${formatNumber(filtered.assets.length)} aset · ${formatNumber(
              filtered.incidents.length
            )} pengaduan · ${formatNumber(filtered.cameras.length)} kamera tampil`}
            className="xl:col-span-8"
            action={
              <button
                type="button"
                onClick={() => setShowAssetModal(true)}
                data-testid="cc-add-asset-btn"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-3 py-1.5 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00]"
              >
                <Plus size={14} /> Daftarkan Aset
              </button>
            }
          >
            <div className="overflow-hidden rounded-xl border border-[var(--cc-border)]">
              <InfrastructureLeafletMap
                assets={filtered.assets}
                incidents={filtered.incidents}
                cameras={filtered.cameras}
                showAssets={showAssets}
                showIncidents={showIncidents}
                showCameras={showCameras}
                heightClass="h-[580px]"
                flyTarget={flyTarget}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[var(--cc-text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Aset Baik
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-[#F4B400]" /> Aset Peringatan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-red-500" /> Kritis / Rusak
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Tiket Normal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-purple-500" /> CCTV
              </span>
            </div>
          </CcPanel>

          <div className="space-y-4 xl:col-span-4">
            <CcPanel title="Kontrol Layer" description="Aktifkan atau sembunyikan overlay peta.">
              <div className="space-y-2.5 text-xs">
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2.5">
                  <span className="font-semibold text-[var(--cc-text)]">Aset Infrastruktur</span>
                  <input
                    type="checkbox"
                    checked={showAssets}
                    onChange={(e) => setShowAssets(e.target.checked)}
                    className="h-4 w-4 accent-[#F4B400]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2.5">
                  <span className="font-semibold text-[var(--cc-text)]">Pengaduan Berkoordinat</span>
                  <input
                    type="checkbox"
                    checked={showIncidents}
                    onChange={(e) => setShowIncidents(e.target.checked)}
                    className="h-4 w-4 accent-[#F4B400]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2.5">
                  <span className="font-semibold text-[var(--cc-text)]">Titik Kamera CCTV</span>
                  <input
                    type="checkbox"
                    checked={showCameras}
                    onChange={(e) => setShowCameras(e.target.checked)}
                    className="h-4 w-4 accent-[#F4B400]"
                  />
                </label>
              </div>
            </CcPanel>

            <CcPanel
              title="Pencarian & Daftar Titik"
              description="Klik salah satu item untuk mengarahkan peta ke koordinat."
            >
              <label className="flex items-center gap-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2">
                <Search size={14} className="text-[var(--cc-text-faint)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama aset, kecamatan, tiket…"
                  className="min-w-0 flex-1 bg-transparent text-xs text-[var(--cc-text)] outline-none placeholder:text-[var(--cc-text-faint)]"
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} aria-label="Hapus pencarian">
                    <X size={13} />
                  </button>
                )}
              </label>

              <div className="custom-scrollbar mt-3 max-h-[260px] divide-y divide-[var(--cc-border)] overflow-y-auto rounded-lg border border-[var(--cc-border)]">
                {filtered.assets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() =>
                      setFlyTarget({ lat: asset.latitude, lng: asset.longitude, zoom: 15 })
                    }
                    className="block w-full px-3 py-2.5 text-left text-xs transition hover:bg-[var(--cc-surface-2)]"
                  >
                    <p className="font-bold text-[var(--cc-text)]">{asset.name}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--cc-text-muted)]">
                      {asset.asset_type} · {asset.district || 'Garut'} · {asset.condition}
                    </p>
                  </button>
                ))}
                {filtered.incidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() =>
                      setFlyTarget({
                        lat: inc.latitude as number,
                        lng: inc.longitude as number,
                        zoom: 15,
                      })
                    }
                    className="block w-full px-3 py-2.5 text-left text-xs transition hover:bg-[var(--cc-surface-2)]"
                  >
                    <p className="font-mono font-bold text-[#F4B400]">{inc.ticket_number}</p>
                    <p className="mt-0.5 line-clamp-1 font-semibold text-[var(--cc-text)]">
                      {inc.title}
                    </p>
                  </button>
                ))}
                {filtered.assets.length === 0 && filtered.incidents.length === 0 && (
                  <div className="p-5 text-center text-xs text-[var(--cc-text-faint)]">
                    Belum ada titik spasial terdaftar. Gunakan tombol &ldquo;Daftarkan Aset&rdquo; untuk
                    menambahkan koordinat infrastruktur.
                  </div>
                )}
              </div>
            </CcPanel>

            <CcPanel title="Tata Kelola Data Spasial">
              <div className="flex items-start gap-2 text-xs text-[var(--cc-text-muted)]">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[var(--cc-pupr-green)]" />
                <span>
                  Peta hanya menampilkan titik dengan koordinat lintang/bujur tervalidasi, tanpa
                  marker perkiraan otomatis.
                </span>
              </div>
            </CcPanel>
          </div>
        </div>
      </div>

      {showAssetModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Registrasi Aset Infrastruktur"
          className="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleSaveAsset(e)}
            className="w-full max-w-[540px] rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--cc-text)]">
                Daftarkan Aset Infrastruktur WebGIS
              </h3>
              <button
                type="button"
                onClick={() => setShowAssetModal(false)}
                aria-label="Tutup form aset"
                className="text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[var(--cc-text-muted)] sm:col-span-2">
                Nama Ruas / Aset *
                <input
                  required
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="Contoh: Jembatan Cimanuk Bojonglarang"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Jenis Aset
                <select
                  value={assetType}
                  onChange={(e) => setAssetType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="JALAN">JALAN KABUPATEN</option>
                  <option value="JEMBATAN">JEMBATAN</option>
                  <option value="IRIGASI">JARINGAN IRIGASI</option>
                  <option value="DRAINASE">DRAINASE / SUNGAI</option>
                  <option value="GEDUNG">BANGUNAN GEDUNG</option>
                  <option value="SPAM">SPAM / AIR MINUM</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Kondisi Teknis
                <select
                  value={assetCondition}
                  onChange={(e) => setAssetCondition(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="GOOD">BAIK (GOOD)</option>
                  <option value="WARNING">WASPADA (WARNING)</option>
                  <option value="DAMAGED">RUSAK (DAMAGED)</option>
                  <option value="CRITICAL">KRITIS (CRITICAL)</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Kecamatan
                <select
                  value={assetDistrict}
                  onChange={(e) => setAssetDistrict(e.target.value)}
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
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Alamat / Patokan
                <input
                  value={assetAddress}
                  onChange={(e) => setAssetAddress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Latitude *
                <input
                  required
                  type="number"
                  step="any"
                  value={assetLat}
                  onChange={(e) => setAssetLat(e.target.value)}
                  placeholder="-7.214"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 font-mono text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--cc-text-muted)]">
                Longitude *
                <input
                  required
                  type="number"
                  step="any"
                  value={assetLng}
                  onChange={(e) => setAssetLng(e.target.value)}
                  placeholder="107.906"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 font-mono text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAssetModal(false)}
                className="rounded-lg border border-[var(--cc-border)] px-3.5 py-2 text-xs font-bold text-[var(--cc-text-muted)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingAsset}
                className="rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] hover:bg-[#D99F00] disabled:opacity-50"
              >
                {savingAsset ? 'Menyimpan…' : 'Simpan Aset'}
              </button>
            </div>
          </form>
        </div>
      )}
    </CommandCenterShell>
  );
}
