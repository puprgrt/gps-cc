'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ENTRANCE_VARIANTS,
  TRANSITION_PRESETS,
  getMinimalVariants,
  resolveTransition,
} from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { StaggerGroup, StaggerItem } from '@/components/motion/MotionPrimitives';
import { MorphingPanel } from '@/components/ui/morphing-panel';
import {
  AlertTriangle,
  Building2,
  ClipboardCheck,
  Download,
  FileUp,
  Layers3,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AssetCondition,
  AssetGeometryType,
  AssetGroup,
  GeoJsonGeometry,
  SimasetAssetRecord,
} from '@/domain/simaset';
import {
  ASSET_CONDITION_META,
  ASSET_GROUP_META,
  ASSET_GROUP_ORDER,
  CONDITION_ORDER,
  canValidateInspections,
  filterSimasetAssets,
} from '@/lib/simasetCore';
import type { CommandCenterAssetRecord } from '@/lib/commandCenterAnalytics';
import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import { CommandCenterShell } from '@/components/command-center/CommandCenterShell';
import {
  CcEmptyState,
  CcMetricCard,
  CcPanel,
  formatDateTime,
  formatNumber,
} from '@/components/command-center/CommandCenterPrimitives';
import { useSimasetData } from '@/components/command-center/simaset/useSimasetData';
import { SimasetAssetFormModal } from '@/components/command-center/simaset/SimasetAssetFormModal';
import { SimasetGeoImportModal } from '@/components/command-center/simaset/SimasetGeoImportModal';
import { SimasetReferenceModal } from '@/components/command-center/simaset/SimasetReferenceModal';
import { SimasetAssetDetailDrawer } from '@/components/command-center/simaset/SimasetAssetDetailDrawer';
import { SimasetWaVerificationPanel } from '@/components/command-center/simaset/SimasetWaVerificationPanel';
import { SimasetMaintenancePanel } from '@/components/command-center/simaset/SimasetMaintenancePanel';

const InfrastructureLeafletMap = dynamic(
  () => import('@/components/command-center/InfrastructureLeafletMap'),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[580px] place-items-center bg-[var(--cc-surface-2)] text-xs text-[var(--cc-text-muted)]">
        Menyiapkan peta WebGIS SIMASET Kabupaten Garut…
      </div>
    ),
  }
);

type WorkspaceTab = 'webgis' | 'inspeksi' | 'whatsapp' | 'pemeliharaan' | 'kedekatan';

function toMapAssetRecord(a: SimasetAssetRecord): CommandCenterAssetRecord {
  return {
    id: a.id,
    asset_code: a.asset_code,
    asset_group: a.asset_group,
    subgroup: a.subgroup,
    asset_type: a.asset_type,
    name: a.name,
    description: a.description,
    bidang: a.bidang,
    address: a.address,
    district: a.district,
    village: a.village,
    latitude: a.latitude,
    longitude: a.longitude,
    geometry_type: a.geometry_type,
    geojson: a.geojson,
    length_m: a.length_m,
    area_m2: a.area_m2,
    condition: a.condition,
    is_uninspected: a.is_uninspected,
    source: a.source || 'SIMASET_WEBGIS',
    observed_at: a.observed_at || a.updated_at,
    updated_at: a.updated_at,
  };
}

export default function InfrastructureCenter() {
  const { isMinimal } = useMotionPreferences();
  const { data, error, refreshing, lastUpdated, reload, setError } = useSimasetData({
    refreshIntervalMs: 45000,
  });
  const alertVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.fadeUp)
    : ENTRANCE_VARIANTS.fadeUp;

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('webgis');
  const [groupFilter, setGroupFilter] = useState<AssetGroup | 'ALL'>('ALL');
  const [assetTypeFilter, setAssetTypeFilter] = useState('ALL');
  const [conditionFilter, setConditionFilter] = useState<AssetCondition | 'ALL'>('ALL');
  const [districtFilter, setDistrictFilter] = useState('ALL');
  const [villageFilter, setVillageFilter] = useState('');
  const [bidangFilter, setBidangFilter] = useState('ALL');
  const [uninspectedOnly, setUninspectedOnly] = useState(false);
  const [query, setQuery] = useState('');

  const [showAssets, setShowAssets] = useState(true);
  const [showIncidents, setShowIncidents] = useState(true);
  const [showCameras, setShowCameras] = useState(true);
  const [showBoundaries, setShowBoundaries] = useState(false);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(
    null
  );

  const [showAssetModal, setShowAssetModal] = useState(false);
  const [editingAsset, setEditingAsset] = useState<SimasetAssetRecord | null>(null);
  const [isDrawingGeometry, setIsDrawingGeometry] = useState(false);
  const [drawingMode, setDrawingMode] = useState<AssetGeometryType | null>(null);
  const [draftGeo, setDraftGeo] = useState<GeoJsonGeometry | null>(null);

  const searchParams = useSearchParams();
  const initialAssetParam = searchParams.get('asset') || '';

  const [showImportModal, setShowImportModal] = useState(false);
  const [showRefModal, setShowRefModal] = useState(false);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(initialAssetParam || null);
  const [preselectedMaintAssetId, setPreselectedMaintAssetId] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!initialAssetParam) return;
    const timer = window.setTimeout(() => {
      setSelectedAssetId(initialAssetParam);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialAssetParam]);

  const filteredAssets = useMemo(
    () =>
      filterSimasetAssets(data.assets, {
        group: groupFilter,
        assetType: assetTypeFilter,
        condition: conditionFilter,
        district: districtFilter,
        village: villageFilter,
        bidang: bidangFilter,
        uninspectedOnly,
        query,
      }),
    [
      data.assets,
      groupFilter,
      assetTypeFilter,
      conditionFilter,
      districtFilter,
      villageFilter,
      bidangFilter,
      uninspectedOnly,
      query,
    ]
  );

  const mapAssets = useMemo(() => filteredAssets.map(toMapAssetRecord), [filteredAssets]);

  const filteredTypes = useMemo(() => {
    if (groupFilter === 'ALL') return data.references;
    return data.references.filter((r) => r.asset_group === groupFilter);
  }, [data.references, groupFilter]);

  const actorRole = data.actor?.role || 'viewer';
  const canManage =
    data.actor?.canManage || actorRole === 'bidang' || actorRole === 'upt';
  const canValidate = canValidateInspections(actorRole);

  const exportUrl = useMemo(() => {
    const sp = new URLSearchParams();
    if (groupFilter !== 'ALL') sp.set('group', groupFilter);
    if (districtFilter !== 'ALL') sp.set('district', districtFilter);
    if (conditionFilter !== 'ALL') sp.set('condition', conditionFilter);
    if (bidangFilter !== 'ALL') sp.set('bidang', bidangFilter);
    if (query.trim()) sp.set('q', query.trim());
    const qs = sp.toString();
    return `/api/command-center/assets/export${qs ? `?${qs}` : ''}`;
  }, [groupFilter, districtFilter, conditionFilter, bidangFilter, query]);

  const handleOpenCreateModal = () => {
    setEditingAsset(null);
    setDraftGeo(null);
    setIsDrawingGeometry(false);
    setDrawingMode(null);
    setShowAssetModal(true);
  };

  const handleStartMapDraw = (geometryType: AssetGeometryType, currentGeo?: GeoJsonGeometry | null) => {
    setActiveTab('webgis');
    setDraftGeo(currentGeo || null);
    setDrawingMode(geometryType);
    setIsDrawingGeometry(true);
  };

  const handleCompleteMapDraw = (geojson: GeoJsonGeometry) => {
    setDraftGeo(geojson);
    setIsDrawingGeometry(false);
    setDrawingMode(null);
  };

  async function handleValidatePendingInspection(
    assetId: string,
    inspectionId: string,
    decision: 'VALIDATED' | 'REJECTED'
  ) {
    setError(null);
    try {
      const res = await fetch(`/api/command-center/assets/${encodeURIComponent(assetId)}/inspections`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inspection_id: inspectionId, decision }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) throw new Error(json.error || 'Gagal memvalidasi inspeksi.');
      setNotice(
        decision === 'VALIDATED'
          ? 'Inspeksi disetujui dan kondisi resmi aset diperbarui.'
          : 'Inspeksi ditolak.'
      );
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memvalidasi inspeksi.');
    }
  }

  return (
    <CommandCenterShell
      title="SIMASET PUPR Garut · Pusat Infrastruktur & WebGIS"
      subtitle="Inventaris aset spasial (SDA, Bina Marga, AMPL, Gedung Negara), inspeksi kondisi tervalidasi, integrasi WhatsApp AI, dan manajemen pemeliharaan."
      dataSource={data.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => void reload()}
    >
      <div className="space-y-4">
        <StaggerGroup className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <StaggerItem>
            <CcMetricCard
              label="Total Aset SIMASET"
              value={formatNumber(data.summary.totalAssets)}
              helper={`SDA ${data.summary.byGroup.SDA} · BM ${data.summary.byGroup.BINA_MARGA} · AMPL ${data.summary.byGroup.AMPL} · GN ${data.summary.byGroup.GEDUNG_NEGARA}`}
              tone="blue"
              icon={<Building2 size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Aset Kritis / Berat"
              value={formatNumber(data.summary.criticalCount + data.summary.heavyCount)}
              helper={`${data.summary.criticalCount} kritis · ${data.summary.heavyCount} berat`}
              tone="red"
              icon={<AlertTriangle size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Belum Diperiksa"
              value={formatNumber(data.summary.uninspectedCount)}
              helper={`${data.summary.pendingInspectionsCount} inspeksi tunggu validasi`}
              tone="gold"
              icon={<ClipboardCheck size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Antrean Verifikasi WA"
              value={formatNumber(data.summary.waVerificationQueueCount)}
              helper={`${data.summary.waReportsTotal} total laporan WhatsApp`}
              tone="gold"
              icon={<MessageSquare size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Pemeliharaan Aktif"
              value={formatNumber(data.summary.maintenanceActiveCount)}
              helper={`${data.summary.maintenanceCompletedCount} pekerjaan selesai`}
              tone="green"
              icon={<Wrench size={18} />}
            />
          </StaggerItem>
        </StaggerGroup>

        <AnimatePresence>
          {(error || notice) && (
            <motion.div
              key={error || notice || 'alert'}
              role="alert"
              variants={alertVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
                error
                  ? 'border-red-500/40 bg-red-500/10 text-red-300'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              <span>{error || notice}</span>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                }}
                className="text-[11px] font-bold underline cursor-pointer"
              >
                Tutup
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Group Selector & Global Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface)] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setGroupFilter('ALL');
                setAssetTypeFilter('ALL');
              }}
              className={`relative rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                groupFilter === 'ALL'
                  ? 'text-white'
                  : 'text-[var(--cc-text-muted)] hover:bg-[var(--cc-surface-2)]'
              }`}
            >
              {groupFilter === 'ALL' && (
                <motion.span
                  layoutId={isMinimal ? undefined : 'simaset-group-pill'}
                  transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                  className="absolute inset-0 rounded-lg bg-[#0F4C81]"
                />
              )}
              <span className="relative z-10">Semua ({data.summary.totalAssets})</span>
            </button>
            {ASSET_GROUP_ORDER.map((g) => {
              const isSelected = groupFilter === g;
              return (
                <button
                  key={g}
                  type="button"
                  data-testid={`simaset-group-${g}`}
                  onClick={() => {
                    setGroupFilter(g);
                    setAssetTypeFilter('ALL');
                  }}
                  className={`relative rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? 'text-white'
                      : 'text-[var(--cc-text-muted)] hover:bg-[var(--cc-surface-2)]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId={isMinimal ? undefined : 'simaset-group-pill'}
                      transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                      className="absolute inset-0 rounded-lg bg-[#0F4C81]"
                    />
                  )}
                  <span className="relative z-10">
                    {ASSET_GROUP_META[g].shortLabel} ({data.summary.byGroup[g] || 0})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  data-testid="cc-add-asset-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-3 py-1.5 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00] active:scale-95 cursor-pointer"
                >
                  <Plus size={14} /> Daftarkan Aset
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  data-testid="simaset-import-geo-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-1.5 text-xs font-bold text-[var(--cc-text)] hover:border-[#F4B400]/60 transition-transform active:scale-95 cursor-pointer"
                >
                  <FileUp size={13} /> Impor Spasial
                </button>
                <button
                  type="button"
                  onClick={() => setShowRefModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-1.5 text-xs font-bold text-[var(--cc-text)] hover:border-[#F4B400]/60 transition-transform active:scale-95 cursor-pointer"
                >
                  <Sparkles size={13} /> + Klasifikasi
                </button>
              </>
            )}
            <a
              href={exportUrl}
              download="simaset-pupr-garut.geojson"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-1.5 text-xs font-bold text-sky-300 hover:border-sky-400/60 transition-transform active:scale-95"
            >
              <Download size={13} /> Ekspor GeoJSON
            </a>
          </div>
        </div>

        {/* Workspace 5-Tab Switcher */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--cc-border)] pb-2">
          {(
            [
              ['webgis', `Peta & Inventaris (${filteredAssets.length})`, <Layers3 key="t1" size={14} />],
              [
                'inspeksi',
                `Inspeksi Kondisi (${data.summary.pendingInspectionsCount} Pending)`,
                <ClipboardCheck key="t2" size={14} />,
              ],
              [
                'whatsapp',
                `Verifikasi WhatsApp (${data.summary.waVerificationQueueCount})`,
                <MessageSquare key="t3" size={14} />,
              ],
              [
                'pemeliharaan',
                `Pemeliharaan (${data.summary.maintenanceActiveCount})`,
                <Wrench key="t4" size={14} />,
              ],
              [
                'kedekatan',
                `Kedekatan & Referensi (${data.proximityAlerts.length})`,
                <MapPin key="t5" size={14} />,
              ],
            ] as Array<[WorkspaceTab, string, React.ReactNode]>
          ).map(([id, label, icon]) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`simaset-tab-${id}`}
                onClick={() => setActiveTab(id)}
                className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#071326]'
                    : 'text-[var(--cc-text-muted)] hover:bg-[var(--cc-surface-2)] hover:text-[var(--cc-text)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId={isMinimal ? undefined : 'simaset-workspace-pill'}
                    transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                    className="absolute inset-0 rounded-lg bg-[#F4B400]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center">{icon}</span>
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: WEBGIS & INVENTARIS (Leaflet-safe fadeOnly morphing) */}
        <MorphingPanel activeKey={activeTab} variant="fadeOnly">
        {activeTab === 'webgis' && (
          <div className="space-y-4">
            <div className="grid gap-2.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface)] p-3 sm:grid-cols-2 lg:grid-cols-6">
              <label className="flex items-center gap-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 lg:col-span-2">
                <Search size={14} className="text-[var(--cc-text-faint)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari kode aset, nama, alias, desa…"
                  className="min-w-0 flex-1 bg-transparent text-xs text-[var(--cc-text)] outline-none"
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} aria-label="Hapus pencarian">
                    <X size={13} />
                  </button>
                )}
              </label>

              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
              >
                <option value="ALL">Semua Kecamatan</option>
                {UPT_KECAMATAN_LIST.map((u) => (
                  <option key={u.uptId} value={u.kecamatan}>
                    {u.kecamatan}
                  </option>
                ))}
              </select>

              <select
                value={assetTypeFilter}
                onChange={(e) => setAssetTypeFilter(e.target.value)}
                className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
              >
                <option value="ALL">Semua Jenis ({filteredTypes.length})</option>
                {filteredTypes.map((r) => (
                  <option key={r.asset_type_code} value={r.asset_type_code}>
                    {r.asset_type_label}
                  </option>
                ))}
              </select>

              <select
                value={conditionFilter}
                onChange={(e) => setConditionFilter(e.target.value as AssetCondition | 'ALL')}
                className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
              >
                <option value="ALL">Semua Kondisi</option>
                {CONDITION_ORDER.map((c) => (
                  <option key={c} value={c}>
                    {ASSET_CONDITION_META[c].label}
                  </option>
                ))}
              </select>

              <select
                value={bidangFilter}
                onChange={(e) => setBidangFilter(e.target.value)}
                className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1.5 text-xs text-[var(--cc-text)] outline-none"
              >
                <option value="ALL">Semua Bidang</option>
                {BIDANG_LIST_ORDER.map((b) => (
                  <option key={b} value={b}>
                    {BIDANG_META_MAP[b].shortLabel}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-3 text-xs sm:col-span-2 lg:col-span-6">
                <input
                  value={villageFilter}
                  onChange={(e) => setVillageFilter(e.target.value)}
                  placeholder="Filter nama desa / kelurahan…"
                  className="w-52 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1 text-xs text-[var(--cc-text)] outline-none"
                />
                <label className="flex cursor-pointer items-center gap-1.5 text-[var(--cc-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={uninspectedOnly}
                    onChange={(e) => setUninspectedOnly(e.target.checked)}
                    className="accent-[#F4B400]"
                  />
                  <span>Hanya Aset Belum Diperiksa</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 text-[var(--cc-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={showBoundaries}
                    onChange={(e) => setShowBoundaries(e.target.checked)}
                    className="accent-[#F4B400]"
                  />
                  <span>Batas Administrasi 42 Kecamatan</span>
                </label>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-12">
              <CcPanel
                title="Peta WebGIS Infrastruktur Kabupaten Garut (SRID 4326)"
                description={`${formatNumber(filteredAssets.length)} aset tampil (Point, LineString, MultiLineString, Polygon, MultiPolygon) · ${formatNumber(
                  data.incidents.length
                )} pengaduan · ${formatNumber(data.cameras.length)} kamera`}
                className="xl:col-span-8"
              >
                <div className="overflow-hidden rounded-xl border border-[var(--cc-border)]">
                  <InfrastructureLeafletMap
                    assets={mapAssets}
                    incidents={data.incidents}
                    cameras={data.cameras}
                    showAssets={showAssets}
                    showIncidents={showIncidents}
                    showCameras={showCameras}
                    showBoundaries={showBoundaries}
                    proximityAlerts={data.proximityAlerts}
                    heightClass="h-[580px]"
                    flyTarget={flyTarget}
                    onSelectAsset={(asset) => setSelectedAssetId(asset.id)}
                    editingMode={isDrawingGeometry ? drawingMode : null}
                    draftGeometry={draftGeo}
                    onSaveDraftGeometry={handleCompleteMapDraw}
                    onCancelEditing={() => {
                      setIsDrawingGeometry(false);
                      setDrawingMode(null);
                    }}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[var(--cc-text-muted)]">
                  {CONDITION_ORDER.map((c) => (
                    <span key={c} className="inline-flex items-center gap-1.5">
                      <i
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: ASSET_CONDITION_META[c].color }}
                      />
                      {ASSET_CONDITION_META[c].shortLabel}
                    </span>
                  ))}
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-purple-500" /> CCTV
                  </span>
                </div>
              </CcPanel>

              <div className="space-y-4 xl:col-span-4">
                <CcPanel title="Overlay Peta" description="Kendalikan visibilitas layer utama.">
                  <div className="space-y-2 text-xs">
                    {[
                      ['Aset SIMASET (Vector & Cluster)', showAssets, setShowAssets],
                      ['Laporan / Pengaduan Berkoordinat', showIncidents, setShowIncidents],
                      ['Titik Kamera CCTV', showCameras, setShowCameras],
                    ].map(([label, val, setter]) => (
                      <label
                        key={String(label)}
                        className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2"
                      >
                        <span className="font-semibold text-[var(--cc-text)]">{String(label)}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) =>
                            (setter as React.Dispatch<React.SetStateAction<boolean>>)(e.target.checked)
                          }
                          className="h-4 w-4 accent-[#F4B400]"
                        />
                      </label>
                    ))}
                  </div>
                </CcPanel>

                <CcPanel
                  title={`Daftar Inventaris (${filteredAssets.length})`}
                  description="Klik aset untuk mengarahkan peta atau membuka profil detail."
                >
                  <div className="custom-scrollbar max-h-[395px] divide-y divide-[var(--cc-border)] overflow-y-auto rounded-lg border border-[var(--cc-border)]">
                    {filteredAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className="flex items-start justify-between gap-2 px-3 py-2.5 text-xs transition hover:bg-[var(--cc-surface-2)]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setFlyTarget({ lat: asset.latitude, lng: asset.longitude, zoom: 15 });
                            setSelectedAssetId(asset.id);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-[#F4B400]">
                              {asset.asset_code}
                            </span>
                            <span className="rounded bg-[var(--cc-surface-2)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--cc-text-faint)]">
                              {asset.geometry_type}
                            </span>
                          </div>
                          <p className="mt-0.5 font-bold text-[var(--cc-text)]">{asset.name}</p>
                          <p className="mt-0.5 text-[11px] text-[var(--cc-text-muted)]">
                            {ASSET_GROUP_META[asset.asset_group].shortLabel} ·{' '}
                            {asset.asset_type_label || asset.asset_type} ·{' '}
                            {asset.district || 'Garut'}
                          </p>
                        </button>
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold"
                          style={{
                            color: ASSET_CONDITION_META[asset.condition].color,
                            backgroundColor: `${ASSET_CONDITION_META[asset.condition].color}22`,
                          }}
                        >
                          {ASSET_CONDITION_META[asset.condition].shortLabel}
                        </span>
                      </div>
                    ))}
                    {filteredAssets.length === 0 && (
                      <div className="p-5 text-center text-xs text-[var(--cc-text-faint)]">
                        Belum ada aset sesuai filter. Klik &ldquo;Daftarkan Aset&rdquo; atau impor
                        GeoJSON / KML / SHP.
                      </div>
                    )}
                  </div>
                </CcPanel>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: INSPEKSI KONDISI & VALIDASI */}
        {activeTab === 'inspeksi' && (
          <CcPanel
            title="Histori & Antrean Validasi Inspeksi Lapangan"
            description="Setiap pemeriksaan tersimpan sebagai histori append-only. Hanya inspeksi berstatus VALIDATED yang memperbarui kondisi resmi aset."
          >
            {data.inspections.length === 0 ? (
              <CcEmptyState
                icon={<ClipboardCheck size={22} />}
                title="Belum ada catatan inspeksi"
                description="Buka detail aset dari peta untuk mencatat formulir inspeksi lapangan."
              />
            ) : (
              <div className="space-y-2.5">
                {data.inspections.map((insp) => (
                  <div
                    key={insp.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedAssetId(insp.asset_id)}
                          className="font-mono font-bold text-[#F4B400] hover:underline"
                        >
                          {insp.asset_code || insp.asset_id}
                        </button>
                        <span className="font-bold text-[var(--cc-text)]">
                          {insp.asset_name || 'Aset Infrastruktur'}
                        </span>
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-extrabold"
                          style={{
                            color: ASSET_CONDITION_META[insp.overall_condition].color,
                            backgroundColor: `${ASSET_CONDITION_META[insp.overall_condition].color}22`,
                          }}
                        >
                          {insp.overall_condition}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--cc-text-muted)]">
                        Pemeriksa: {insp.inspector_name} · {formatDateTime(insp.inspected_at)} ·
                        Kanal: {insp.source_channel}
                      </p>
                      {insp.notes && <p className="text-[var(--cc-text)]">{insp.notes}</p>}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${
                          insp.validation_status === 'VALIDATED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : insp.validation_status === 'REJECTED'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {insp.validation_status}
                      </span>
                      {canValidate && insp.validation_status === 'PENDING_VALIDATION' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void handleValidatePendingInspection(
                                insp.asset_id,
                                insp.id,
                                'VALIDATED'
                              )
                            }
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                          >
                            Validasi
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleValidatePendingInspection(
                                insp.asset_id,
                                insp.id,
                                'REJECTED'
                              )
                            }
                            className="rounded-lg border border-red-500/40 px-2.5 py-1 text-[11px] font-bold text-red-300"
                          >
                            Tolak
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CcPanel>
        )}

        {/* TAB 3: VERIFIKASI WHATSAPP */}
        {activeTab === 'whatsapp' && (
          <SimasetWaVerificationPanel
            reports={data.waReports}
            assets={data.assets}
            actorRole={actorRole}
            onRefresh={reload}
            onSelectAsset={(id) => setSelectedAssetId(id)}
          />
        )}

        {/* TAB 4: PEMELIHARAAN */}
        {activeTab === 'pemeliharaan' && (
          <SimasetMaintenancePanel
            maintenance={data.maintenance}
            assets={data.assets}
            waReports={data.waReports}
            actorRole={actorRole}
            preselectedAssetId={preselectedMaintAssetId}
            onRefresh={reload}
            onSelectAsset={(id) => setSelectedAssetId(id)}
          />
        )}

        {/* TAB 5: KEDEKATAN & KATALOG REFERENSI */}
        {activeTab === 'kedekatan' && (
          <div className="grid gap-4 xl:grid-cols-12">
            <CcPanel
              title="Analisis Kedekatan Laporan dengan Geometri Aset (<= 500 m)"
              description="Menghitung jarak terdekat antara tiket pengaduan berkoordinat dan objek Point/Line/Polygon SIMASET."
              className="xl:col-span-6"
            >
              {data.proximityAlerts.length === 0 ? (
                <CcEmptyState
                  icon={<MapPin size={20} />}
                  title="Belum ada tautan kedekatan spasial"
                  description="Tautan muncul otomatis jika ada tiket pengaduan berjarak <= 500 meter dari geometri aset."
                />
              ) : (
                <div className="space-y-2">
                  {data.proximityAlerts.map((al) => (
                    <button
                      key={`${al.incident_id}-${al.asset_id}`}
                      type="button"
                      onClick={() => setSelectedAssetId(al.asset_id)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3 text-left text-xs hover:border-[#F4B400]/50"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] font-bold text-orange-400">
                          {al.ticket_number} ↔ {al.asset_code}
                        </p>
                        <p className="truncate font-bold text-[var(--cc-text)]">
                          {al.asset_name}
                        </p>
                        <p className="truncate text-[11px] text-[var(--cc-text-muted)]">
                          {al.incident_title}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-extrabold text-[#F4B400]">
                        {al.distance_m} m
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </CcPanel>

            <CcPanel
              title={`Master Klasifikasi Referensi (${data.references.length} Jenis)`}
              description="Klasifikasi aset terstruktur di 4 kelompok utama yang dapat diperluas dinamis."
              className="xl:col-span-6"
              action={
                canManage ? (
                  <button
                    type="button"
                    onClick={() => setShowRefModal(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C81] px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    <Plus size={12} /> Tambah Jenis
                  </button>
                ) : null
              }
            >
              <div className="custom-scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1 text-xs">
                {data.references.map((ref) => (
                  <div
                    key={ref.asset_type_code}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2"
                  >
                    <div>
                      <p className="font-bold text-[var(--cc-text)]">{ref.asset_type_label}</p>
                      <p className="text-[10px] text-[var(--cc-text-muted)]">
                        {ASSET_GROUP_META[ref.asset_group].shortLabel} · {ref.subgroup} · Geo:{' '}
                        {ref.allowed_geometries.join(', ')}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-[var(--cc-text-faint)]">
                      {ref.asset_type_code}
                    </span>
                  </div>
                ))}
              </div>
            </CcPanel>
          </div>
        )}
        </MorphingPanel>
      </div>

      {/* Registration / Edit Asset Modal (kept mounted & CSS-hidden while drawing on map!) */}
      <SimasetAssetFormModal
        open={showAssetModal}
        minimized={isDrawingGeometry}
        editingAsset={editingAsset}
        references={data.references}
        drawnGeoJson={draftGeo}
        onStartMapDraw={handleStartMapDraw}
        onClose={() => {
          setShowAssetModal(false);
          setIsDrawingGeometry(false);
          setDrawingMode(null);
        }}
        onSaved={async (saved) => {
          setFlyTarget({ lat: saved.latitude, lng: saved.longitude, zoom: 15 });
          setNotice(`Aset ${saved.asset_code} (${saved.name}) berhasil disimpan.`);
          await reload();
        }}
      />

      <SimasetGeoImportModal
        open={showImportModal}
        references={data.references}
        onClose={() => setShowImportModal(false)}
        onImported={async (count) => {
          setNotice(`${count} fitur spasial berhasil diimpor ke WebGIS SIMASET.`);
          await reload();
        }}
      />

      <SimasetReferenceModal
        open={showRefModal}
        onClose={() => setShowRefModal(false)}
        onSaved={async () => {
          setNotice('Klasifikasi jenis aset baru berhasil ditambahkan.');
          await reload();
        }}
      />

      <SimasetAssetDetailDrawer
        assetId={selectedAssetId}
        fallbackAsset={data.assets.find((a) => a.id === selectedAssetId) || null}
        actorRole={actorRole}
        canManage={canManage}
        references={data.references}
        onClose={() => setSelectedAssetId(null)}
        onFocusMap={(asset) => {
          setActiveTab('webgis');
          setFlyTarget({ lat: asset.latitude, lng: asset.longitude, zoom: 16 });
        }}
        onEditAsset={(asset) => {
          setEditingAsset(asset);
          setDraftGeo(asset.geojson || null);
          setSelectedAssetId(null);
          setShowAssetModal(true);
        }}
        onCreateMaintenance={(asset) => {
          setPreselectedMaintAssetId(asset.id);
          setSelectedAssetId(null);
          setActiveTab('pemeliharaan');
        }}
        onRefreshParent={reload}
      />
    </CommandCenterShell>
  );
}
