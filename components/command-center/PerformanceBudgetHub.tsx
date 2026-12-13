'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FileCheck,
  FilePlus,
  FileSpreadsheet,
  FileText,
  MapPin,
  Pencil,
  Percent,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import type {
  AnnualActivityPlan,
  BidangPerformanceScorecard,
  ContractDocumentRecord,
  MonthlySCurvePoint,
  PackageDeviationAnalysis,
  WorkPackageRecord,
} from '@/lib/performanceBudget';
import type { CommandCenterAssetRecord } from '@/lib/commandCenterAnalytics';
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
import { AnimatedDialog } from '@/components/ui/animated-dialog';
import { StaggerGroup, StaggerItem } from '@/components/motion';

const InfrastructureLeafletMap = dynamic(
  () => import('@/components/command-center/InfrastructureLeafletMap'),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[380px] place-items-center rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] text-xs text-[var(--cc-text-muted)]">
        Memuat Peta Progres Pekerjaan GIS…
      </div>
    ),
  }
);

interface PerformanceData {
  plans: AnnualActivityPlan[];
  packages: WorkPackageRecord[];
  sCurve: MonthlySCurvePoint[];
  documents: ContractDocumentRecord[];
  scorecard: BidangPerformanceScorecard[];
  overall: {
    totalPagu: number;
    totalFinancialRealized: number;
    financialPct: number;
    avgTargetPhysical: number;
    avgRealizedPhysical: number;
    physicalDeviationPct: number;
    totalPackages: number;
    criticalDeviationPackages: number;
  };
  deviations: PackageDeviationAnalysis[];
}

export default function PerformanceBudgetHub() {
  const { data: ccData, refreshing, lastUpdated, reload } = useCommandCenterData({
    refreshIntervalMs: 35000,
  });

  const [perfData, setPerfData] = useState<PerformanceData | null>(null);
  const [loadingPerf, setLoadingPerf] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filter state
  const [search, setSearch] = useState('');
  const [bidangFilter, setBidangFilter] = useState('ALL');
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);

  // Modals
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showDocModal, setShowDocModal] = useState(false);

  // New plan form
  const [newProgCode, setNewProgCode] = useState('1.03.10.2.03');
  const [newProgName, setNewProgName] = useState('Program Penyelenggaraan Jalan Kabupaten');
  const [newActName, setNewActName] = useState('');
  const [newBidang, setNewBidang] = useState('BINA_MARGA');
  const [newUpt, setNewUpt] = useState('');
  const [newPagu, setNewPagu] = useState('750000000');
  const [newTargetPhys, setNewTargetPhys] = useState('80');
  const [newRealPhys, setNewRealPhys] = useState('75');
  const [newRealFin, setNewRealFin] = useState('500000000');
  const [savingPlan, setSavingPlan] = useState(false);

  // Update package progress form
  const [selectedPkg, setSelectedPkg] = useState<WorkPackageRecord | null>(null);
  const [updTargetPhys, setUpdTargetPhys] = useState('');
  const [updRealPhys, setUpdRealPhys] = useState('');
  const [updPaidFin, setUpdPaidFin] = useState('');
  const [updStatus, setUpdStatus] = useState<WorkPackageRecord['status']>('BERJALAN');
  const [savingProgress, setSavingProgress] = useState(false);

  // Add contract document form
  const [docPackageId, setDocPackageId] = useState('');
  const [docType, setDocType] = useState<ContractDocumentRecord['doc_type']>('KONTRAK');
  const [docNumber, setDocNumber] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docSignedAt, setDocSignedAt] = useState(new Date().toISOString().slice(0, 10));
  const [docValue, setDocValue] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);

  const loadPerformanceData = useCallback(async () => {
    try {
      const res = await fetch('/api/command-center/performance', { cache: 'no-store' });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: PerformanceData;
      };
      if (res.ok && json.success && json.data) {
        setPerfData(json.data);
      }
    } catch {
      // Ignore silent error
    } finally {
      setLoadingPerf(false);
    }
  }, []);

  useEffect(() => {
    void loadPerformanceData();
  }, [loadPerformanceData]);

  async function handleCreatePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!newProgCode.trim() || !newActName.trim()) return;
    setSavingPlan(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch('/api/command-center/performance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPSERT_PLAN',
          program_code: newProgCode.trim(),
          program_name: newProgName.trim(),
          activity_name: newActName.trim(),
          bidang: newBidang,
          upt_code: newUpt || null,
          pagu_rupiah: Number(newPagu),
          target_physical_pct: Number(newTargetPhys),
          realized_physical_pct: Number(newRealPhys),
          realized_financial_rupiah: Number(newRealFin),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menyimpan rencana kegiatan.');
      }
      setShowPlanModal(false);
      setNewActName('');
      setNotice('Rencana kegiatan tahunan (RKA/DPA) berhasil ditambahkan.');
      await loadPerformanceData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan kegiatan.');
    } finally {
      setSavingPlan(false);
    }
  }

  async function handleUpdatePackageProgress(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPkg) return;
    setSavingProgress(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch('/api/command-center/performance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_PACKAGE_PROGRESS',
          package_id: selectedPkg.id,
          target_physical_pct: updTargetPhys ? Number(updTargetPhys) : undefined,
          realized_physical_pct: Number(updRealPhys),
          paid_financial_rupiah: Number(updPaidFin),
          status: updStatus,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal memperbarui progres paket.');
      }
      setShowProgressModal(false);
      setSelectedPkg(null);
      setNotice('Progres fisik & keuangan paket pekerjaan berhasil diperbarui.');
      await loadPerformanceData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui paket.');
    } finally {
      setSavingProgress(false);
    }
  }

  async function handleAddContractDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!docPackageId || !docNumber.trim() || !docTitle.trim()) return;
    setSavingDoc(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch('/api/command-center/performance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ADD_CONTRACT_DOC',
          package_id: docPackageId,
          doc_type: docType,
          doc_number: docNumber.trim(),
          title: docTitle.trim(),
          signed_at: docSignedAt,
          value_rupiah: docValue ? Number(docValue) : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal merekam dokumen kontrak.');
      }
      setShowDocModal(false);
      setDocNumber('');
      setDocTitle('');
      setDocValue('');
      setNotice(`Dokumen ${docType} berhasil diarsipkan ke paket pekerjaan.`);
      await loadPerformanceData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan dokumen.');
    } finally {
      setSavingDoc(false);
    }
  }

  const packages = perfData?.packages || [];
  const plans = perfData?.plans || [];
  const sCurve = perfData?.sCurve || [];
  const documents = perfData?.documents || [];
  const scorecard = perfData?.scorecard || [];
  const overall = perfData?.overall;
  const deviations = perfData?.deviations || [];

  const filteredPackages = useMemo(() => {
    return packages.filter((pkg) => {
      if (bidangFilter !== 'ALL' && pkg.bidang !== bidangFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        pkg.package_code.toLowerCase().includes(q) ||
        pkg.package_name.toLowerCase().includes(q) ||
        pkg.district.toLowerCase().includes(q) ||
        pkg.contractor.toLowerCase().includes(q)
      );
    });
  }, [packages, bidangFilter, search]);

  // Convert work packages to synthetic GIS assets for map plotting
  const packageGisAssets: CommandCenterAssetRecord[] = useMemo(() => {
    return filteredPackages
      .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
      .map((p) => {
        const cond =
          p.status === 'SELESAI'
            ? 'GOOD'
            : p.status === 'KRITIS_DEVIASI'
              ? 'CRITICAL'
              : p.status === 'PHO'
                ? 'GOOD'
                : 'MODERATE';
        return {
          id: p.id,
          asset_code: p.package_code,
          asset_group: p.bidang,
          asset_type: 'PAKET_PEKERJAAN',
          name: p.package_name,
          description: `Kontraktor: ${p.contractor} · Fisik: ${p.realized_physical_pct}% (Target ${p.target_physical_pct}%) · Nilai: Rp ${p.contract_value_rupiah.toLocaleString('id-ID')}`,
          district: p.district,
          latitude: p.latitude,
          longitude: p.longitude,
          condition: cond,
        };
      });
  }, [filteredPackages]);

  return (
    <CommandCenterShell
      title="Manajemen Kinerja, Anggaran & Paket Pekerjaan PUPR"
      subtitle="Perencanaan DPA/RKA tahunan, monitoring fisik vs keuangan (Kurva-S), pemetaan GIS paket pekerjaan, arsip kontrak/BAST, dan evaluasi kinerja bidang."
      dataSource={ccData.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing || loadingPerf}
      onRefresh={() => {
        void reload();
        void loadPerformanceData();
      }}
    >
      <div className="space-y-4">
        {/* Top Metric Cards */}
        <StaggerGroup className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StaggerItem>
            <CcMetricCard
              label="Pagu Anggaran 2026"
              value={`Rp ${formatNumber(Math.round((overall?.totalPagu ?? 9280000000) / 1000000000))} M`}
              helper={`Realisasi Rp ${formatNumber(Math.round((overall?.totalFinancialRealized ?? 7280000000) / 1000000000))} M (${overall?.financialPct ?? 78.4}%)`}
              tone="blue"
              icon={<DollarSign size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Realisasi Fisik Rata-rata"
              value={`${overall?.avgRealizedPhysical ?? 82.8}%`}
              helper={`Target rencana ${overall?.avgTargetPhysical ?? 86.8}%`}
              tone="green"
              icon={<Percent size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Deviasi Rencana vs Realisasi"
              value={`${overall?.physicalDeviationPct ?? -4.0}%`}
              helper={
                (overall?.physicalDeviationPct ?? 0) < 0
                  ? 'Keterlambatan fisik rata-rata'
                  : 'Melampaui target rencana'
              }
              tone={(overall?.physicalDeviationPct ?? 0) <= -5 ? 'red' : 'gold'}
              icon={<TrendingDown size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Paket Deviasi Kritis"
              value={formatNumber(overall?.criticalDeviationPackages ?? 1)}
              helper={`Dari ${formatNumber(overall?.totalPackages ?? 4)} paket pekerjaan aktif`}
              tone={Number(overall?.criticalDeviationPackages ?? 0) > 0 ? 'red' : 'green'}
              icon={<AlertTriangle size={18} />}
            />
          </StaggerItem>
        </StaggerGroup>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-red)]"
          >
            {errorMsg}
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-green)]">
            {notice}
          </div>
        )}

        {/* Kurva-S Monitoring Fisik vs Keuangan */}
        <CcPanel
          title="Kurva-S Target vs Realisasi Fisik & Keuangan"
          description="Monitoring kurva akumulasi rencana (garis putus-putus) dan realisasi aktual tahun anggaran berjalan."
        >
          <div className="h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sCurve} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="month" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} domain={[0, 100]} unit="%" />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#071326',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Line
                  type="monotone"
                  dataKey="targetPhysicalPct"
                  name="Target Fisik (%)"
                  stroke="#38BDF8"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="realizedPhysicalPct"
                  name="Realisasi Fisik (%)"
                  stroke="#0284C7"
                  strokeWidth={3}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="targetFinancialPct"
                  name="Target Keuangan (%)"
                  stroke="#FBBF24"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="realizedFinancialPct"
                  name="Realisasi Keuangan (%)"
                  stroke="#F59E0B"
                  strokeWidth={3}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CcPanel>

        <div className="grid gap-4 xl:grid-cols-12">
          {/* Paket Pekerjaan & GIS Location Column */}
          <div className="space-y-4 xl:col-span-7">
            <CcPanel
              title="Peta Sebaran Paket Pekerjaan GIS"
              description="Titik proyek infrastruktur aktif (Merah: Deviasi Kritis, Biru/Kuning: Berjalan, Hijau: PHO/Selesai)."
            >
              <div className="overflow-hidden rounded-xl border border-[var(--cc-border)]">
                <InfrastructureLeafletMap
                  assets={packageGisAssets}
                  incidents={[]}
                  cameras={[]}
                  showAssets={true}
                  showIncidents={false}
                  showCameras={false}
                  heightClass="h-[360px]"
                  flyTarget={flyTarget}
                />
              </div>
            </CcPanel>

            {/* Monitoring Paket Pekerjaan Table */}
            <CcPanel
              title="Daftar Paket Pekerjaan Berjalan"
              description="Monitoring progres fisik dan keuangan per paket pekerjaan."
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={bidangFilter}
                    onChange={(e) => setBidangFilter(e.target.value)}
                    className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1 text-xs text-[var(--cc-text)] outline-none"
                  >
                    <option value="ALL">Semua Bidang</option>
                    {BIDANG_LIST_ORDER.map((b) => (
                      <option key={b} value={b}>
                        {BIDANG_META_MAP[b].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
              }
            >
              <div className="custom-scrollbar max-h-[460px] divide-y divide-[var(--cc-border)] overflow-y-auto">
                {filteredPackages.map((pkg) => {
                  const dev = Math.round((pkg.realized_physical_pct - pkg.target_physical_pct) * 10) / 10;
                  return (
                    <div key={pkg.id} className="py-3 text-xs first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-extrabold text-[#F4B400]">
                              {pkg.package_code}
                            </span>
                            <CcStatusBadge status={pkg.status} />
                          </div>
                          <p className="mt-1 font-extrabold text-[var(--cc-text)]">{pkg.package_name}</p>
                          <p className="mt-0.5 text-[11px] text-[var(--cc-text-muted)]">
                            {pkg.contractor} · Kec. {pkg.district} · Kontrak: {pkg.contract_number}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {Number.isFinite(pkg.latitude) && (
                            <button
                              type="button"
                              onClick={() => setFlyTarget({ lat: pkg.latitude, lng: pkg.longitude, zoom: 16 })}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2 py-1 text-[11px] font-bold text-[var(--cc-pupr-sky)] hover:border-[#F4B400]"
                            >
                              <MapPin size={11} /> Peta
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPkg(pkg);
                              setUpdTargetPhys(String(pkg.target_physical_pct));
                              setUpdRealPhys(String(pkg.realized_physical_pct));
                              setUpdPaidFin(String(pkg.paid_financial_rupiah));
                              setUpdStatus(pkg.status);
                              setShowProgressModal(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-[#0F4C81] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#0B3A63]"
                          >
                            <Pencil size={11} /> Update Progres
                          </button>
                        </div>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] tabular-nums sm:grid-cols-4">
                        <div className="rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-2">
                          <p className="text-[10px] text-[var(--cc-text-faint)]">Target Fisik</p>
                          <p className="font-mono font-bold text-[var(--cc-text)]">{pkg.target_physical_pct}%</p>
                        </div>
                        <div className="rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-2">
                          <p className="text-[10px] text-[var(--cc-text-faint)]">Realisasi Fisik</p>
                          <p className="font-mono font-bold text-[var(--cc-pupr-sky)]">{pkg.realized_physical_pct}%</p>
                        </div>
                        <div className="rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-2">
                          <p className="text-[10px] text-[var(--cc-text-faint)]">Deviasi Fisik</p>
                          <p
                            className={`font-mono font-extrabold ${
                              dev <= -10
                                ? 'text-[var(--cc-pupr-red)]'
                                : dev < 0
                                  ? 'text-[var(--cc-pupr-amber)]'
                                  : 'text-[var(--cc-pupr-green)]'
                            }`}
                          >
                            {dev > 0 ? `+${dev}%` : `${dev}%`}
                          </p>
                        </div>
                        <div className="rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-2">
                          <p className="text-[10px] text-[var(--cc-text-faint)]">Pencairan Keuangan</p>
                          <p className="font-mono font-bold text-[#F4B400]">
                            {Math.round((pkg.paid_financial_rupiah / pkg.contract_value_rupiah) * 100)}%
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CcPanel>
          </div>

          {/* Right Column: Plans, Contracts, Deviation Analysis */}
          <div className="space-y-4 xl:col-span-5">
            {/* Annual Activity Planning */}
            <CcPanel
              title="Perencanaan Kegiatan Tahunan (RKA / DPA)"
              description="Target pagu anggaran dan kinerja program per bidang."
              action={
                <button
                  type="button"
                  onClick={() => setShowPlanModal(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#F4B400] px-2.5 py-1.5 text-xs font-extrabold text-[#071326] hover:bg-[#D99F00]"
                >
                  <Plus size={13} /> Tambah DPA
                </button>
              }
            >
              <div className="custom-scrollbar max-h-[300px] divide-y divide-[var(--cc-border)] overflow-y-auto">
                {plans.map((pl) => (
                  <div key={pl.id} className="py-2.5 text-xs first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-[var(--cc-pupr-sky)]">
                        {pl.program_code}
                      </span>
                      <CcStatusBadge status={pl.status} />
                    </div>
                    <p className="mt-0.5 font-bold text-[var(--cc-text)]">{pl.activity_name}</p>
                    <p className="text-[11px] text-[var(--cc-text-muted)]">
                      {BIDANG_META_MAP[pl.bidang]?.shortLabel || pl.bidang}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums text-[var(--cc-text-secondary)]">
                      <span>Pagu: <strong>Rp {pl.pagu_rupiah.toLocaleString('id-ID')}</strong></span>
                      <span>Fisik: <strong>{pl.realized_physical_pct}%</strong> (Target {pl.target_physical_pct}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </CcPanel>

            {/* Contract Documents & Berita Acara */}
            <CcPanel
              title="Dokumentasi Kontrak & Berita Acara"
              description="Arsip KONTRAK, SPMK, ADDENDUM, PHO, FHO, dan BAST pekerjaan."
              action={
                <button
                  type="button"
                  onClick={() => setShowDocModal(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1 text-xs font-bold text-[#F4B400] hover:border-[#F4B400]"
                >
                  <FilePlus size={13} /> Catat Dokumen
                </button>
              }
            >
              <div className="custom-scrollbar max-h-[260px] divide-y divide-[var(--cc-border)] overflow-y-auto">
                {documents.map((doc) => (
                  <div key={doc.id} className="py-2.5 text-xs first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-[var(--cc-surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F4B400]">
                        {doc.doc_type}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--cc-text-faint)]">{doc.signed_at}</span>
                    </div>
                    <p className="mt-1 font-bold text-[var(--cc-text)]">{doc.title}</p>
                    <p className="text-[11px] font-mono text-[var(--cc-text-muted)]">
                      No: {doc.doc_number} {doc.value_rupiah ? `· Rp ${doc.value_rupiah.toLocaleString('id-ID')}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </CcPanel>

            {/* Deviation & SCM Recommendations */}
            <CcPanel
              title="Analisis Deviasi & Rekomendasi SCM"
              description="Deteksi deviasi fisik terhadap kurva-S untuk rapat pembuktian Show Cause Meeting."
            >
              <div className="space-y-2">
                {deviations.map((dev) => (
                  <div
                    key={dev.package_id}
                    className={`rounded-xl border p-3 text-xs ${
                      dev.severity === 'KRITIS'
                        ? 'border-red-500/40 bg-red-500/10'
                        : dev.severity === 'PERINGATAN'
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : 'border-[var(--cc-border)] bg-[var(--cc-surface-2)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[var(--cc-text)]">{dev.package_code}</span>
                      <span
                        className={`font-mono font-extrabold tabular-nums ${
                          dev.physicalDeviationPct <= -10
                            ? 'text-[var(--cc-pupr-red)]'
                            : dev.physicalDeviationPct < 0
                              ? 'text-[var(--cc-pupr-amber)]'
                              : 'text-[var(--cc-pupr-green)]'
                        }`}
                      >
                        {dev.physicalDeviationPct}% Deviasi
                      </span>
                    </div>
                    <p className="mt-1 font-bold text-[var(--cc-text-secondary)]">{dev.package_name}</p>
                    <p className="mt-1 text-[11px] text-[var(--cc-text-muted)]">{dev.recommendation}</p>
                  </div>
                ))}
              </div>
            </CcPanel>
          </div>
        </div>

        {/* Bidang Performance Scorecard */}
        <CcPanel
          title="Evaluasi Kinerja Bidang & UPT (Scorecard)"
          description="Pemeringkatan capaian keuangan, fisik, dan pengendalian paket terlambat per bidang."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {scorecard.map((sc) => (
              <div
                key={sc.bidang}
                className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[var(--cc-text)]">{sc.shortLabel}</span>
                  <span
                    className={`grid h-6 w-6 place-items-center rounded font-mono text-xs font-black ${
                      sc.grade === 'A'
                        ? 'bg-emerald-500/20 text-[var(--cc-pupr-green)]'
                        : sc.grade === 'B'
                          ? 'bg-sky-500/20 text-[var(--cc-pupr-sky)]'
                          : sc.grade === 'C'
                            ? 'bg-amber-500/20 text-[#F4B400]'
                            : 'bg-red-500/20 text-[var(--cc-pupr-red)]'
                    }`}
                  >
                    {sc.grade}
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-[11px] tabular-nums text-[var(--cc-text-muted)]">
                  <p>
                    Pagu: <strong>Rp {formatNumber(Math.round(sc.totalPaguRupiah / 1000000))} Jt</strong>
                  </p>
                  <p>
                    Realisasi Keuangan: <strong>{sc.financialPct}%</strong>
                  </p>
                  <p>
                    Realisasi Fisik: <strong>{sc.avgRealizedPhysicalPct}%</strong> (Deviasi {sc.deviationPct}%)
                  </p>
                  <p>
                    Paket Terlambat: <strong className={sc.delayedPackages > 0 ? 'text-[var(--cc-pupr-red)]' : ''}>{sc.delayedPackages}</strong> dari {sc.packageCount}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CcPanel>
      </div>

      {/* Modal Tambah Rencana Kegiatan */}
      <AnimatedDialog
        open={showPlanModal}
        onClose={() => setShowPlanModal(false)}
        ariaLabel="Tambah Rencana Kegiatan"
        className="max-w-[500px]"
        zIndexClassName="z-[1000]"
      >
        <form
          onSubmit={(e) => void handleCreatePlan(e)}
          className="my-auto w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] p-4 sm:p-5 shadow-2xl"
        >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--cc-text)]">
                Tambah Rencana Kegiatan DPA/RKA
              </h3>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block font-semibold text-[var(--cc-text-muted)]">
                Kode Program *
                <input
                  required
                  value={newProgCode}
                  onChange={(e) => setNewProgCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="block font-semibold text-[var(--cc-text-muted)]">
                Nama Program *
                <input
                  required
                  value={newProgName}
                  onChange={(e) => setNewProgName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="block font-semibold text-[var(--cc-text-muted)]">
                Nama Kegiatan / Sub Kegiatan *
                <input
                  required
                  value={newActName}
                  onChange={(e) => setNewActName(e.target.value)}
                  placeholder="Contoh: Pemeliharaan Berkala Ruas Garut - Leuwigoong"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="font-semibold text-[var(--cc-text-muted)]">
                  Bidang
                  <select
                    value={newBidang}
                    onChange={(e) => setNewBidang(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                  >
                    {BIDANG_LIST_ORDER.map((b) => (
                      <option key={b} value={b}>
                        {BIDANG_META_MAP[b].shortLabel}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="font-semibold text-[var(--cc-text-muted)]">
                  Pagu Anggaran (Rp) *
                  <input
                    type="number"
                    required
                    value={newPagu}
                    onChange={(e) => setNewPagu(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                  />
                </label>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="rounded-lg border border-[var(--cc-border)] px-3.5 py-2 text-xs font-bold text-[var(--cc-text-muted)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingPlan}
                className="rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] hover:bg-[#D99F00] disabled:opacity-50"
              >
                {savingPlan ? 'Menyimpan…' : 'Simpan DPA'}
              </button>
            </div>
          </form>
      </AnimatedDialog>

      {/* Modal Update Progres Paket */}
      <AnimatedDialog
        open={Boolean(showProgressModal && selectedPkg)}
        onClose={() => setShowProgressModal(false)}
        ariaLabel="Update Progres Paket Pekerjaan"
        className="max-w-[480px]"
        zIndexClassName="z-[1000]"
      >
        {selectedPkg && (
          <form
            onSubmit={(e) => void handleUpdatePackageProgress(e)}
            className="my-auto w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] p-4 sm:p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[var(--cc-text)]">
                  Update Progres Pekerjaan
                </h3>
                <p className="font-mono text-xs text-[#F4B400]">{selectedPkg.package_code}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowProgressModal(false)}
                className="text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <p className="font-bold text-[var(--cc-text)]">{selectedPkg.package_name}</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="font-semibold text-[var(--cc-text-muted)]">
                  Target Fisik Rencana (%)
                  <input
                    type="number"
                    step="0.1"
                    value={updTargetPhys}
                    onChange={(e) => setUpdTargetPhys(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                  />
                </label>
                <label className="font-semibold text-[var(--cc-text-muted)]">
                  Realisasi Fisik Lapangan (%) *
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={updRealPhys}
                    onChange={(e) => setUpdRealPhys(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                  />
                </label>
              </div>
              <label className="block font-semibold text-[var(--cc-text-muted)]">
                Pencairan Keuangan (Rp) *
                <input
                  type="number"
                  required
                  value={updPaidFin}
                  onChange={(e) => setUpdPaidFin(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="block font-semibold text-[var(--cc-text-muted)]">
                Status Pelaksanaan
                <select
                  value={updStatus}
                  onChange={(e) => setUpdStatus(e.target.value as any)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="PERSIAPAN">PERSIAPAN</option>
                  <option value="BERJALAN">BERJALAN</option>
                  <option value="KRITIS_DEVIASI">KRITIS_DEVIASI</option>
                  <option value="PHO">PHO</option>
                  <option value="FHO">FHO</option>
                  <option value="SELESAI">SELESAI</option>
                </select>
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowProgressModal(false)}
                className="rounded-lg border border-[var(--cc-border)] px-3.5 py-2 text-xs font-bold text-[var(--cc-text-muted)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingProgress}
                className="rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#0B3A63] disabled:opacity-50"
              >
                {savingProgress ? 'Menyimpan…' : 'Simpan Progres'}
              </button>
            </div>
          </form>
        )}
      </AnimatedDialog>

      {/* Modal Tambah Dokumen Kontrak / Berita Acara */}
      <AnimatedDialog
        open={showDocModal}
        onClose={() => setShowDocModal(false)}
        ariaLabel="Catat Dokumen Kontrak"
        className="max-w-[480px]"
        zIndexClassName="z-[1000]"
      >
        <form
          onSubmit={(e) => void handleAddContractDoc(e)}
          className="my-auto w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-surface)] p-4 sm:p-5 shadow-2xl"
        >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--cc-text)]">
                Arsipkan Dokumen / Berita Acara
              </h3>
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                className="text-[var(--cc-text-muted)] hover:text-[var(--cc-text)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block font-semibold text-[var(--cc-text-muted)]">
                Paket Pekerjaan *
                <select
                  required
                  value={docPackageId}
                  onChange={(e) => setDocPackageId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                >
                  <option value="">-- Pilih Paket Pekerjaan --</option>
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.package_code} · {p.package_name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="font-semibold text-[var(--cc-text-muted)]">
                  Jenis Dokumen
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as any)}
                    className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-2 text-xs text-[var(--cc-text)] outline-none"
                  >
                    <option value="KONTRAK">KONTRAK</option>
                    <option value="SPMK">SPMK</option>
                    <option value="ADDENDUM">ADDENDUM</option>
                    <option value="PHO">PHO</option>
                    <option value="FHO">FHO</option>
                    <option value="BAST">BAST</option>
                  </select>
                </label>
                <label className="font-semibold text-[var(--cc-text-muted)]">
                  Tanggal Penandatanganan *
                  <input
                    type="date"
                    required
                    value={docSignedAt}
                    onChange={(e) => setDocSignedAt(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-1.5 text-xs text-[var(--cc-text)] outline-none"
                  />
                </label>
              </div>
              <label className="block font-semibold text-[var(--cc-text-muted)]">
                Nomor Dokumen / Berita Acara *
                <input
                  required
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="Contoh: 620/SPK-014/BM-PUPR/2026"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="block font-semibold text-[var(--cc-text-muted)]">
                Judul Dokumen *
                <input
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Contoh: Berita Acara Serah Terima Pertama (PHO)"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
              <label className="block font-semibold text-[var(--cc-text-muted)]">
                Nilai Nominal Terkait (Rp, Opsional)
                <input
                  type="number"
                  value={docValue}
                  onChange={(e) => setDocValue(e.target.value)}
                  placeholder="1850000000"
                  className="mt-1 w-full rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-3 py-2 text-xs text-[var(--cc-text)] outline-none"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                className="rounded-lg border border-[var(--cc-border)] px-3.5 py-2 text-xs font-bold text-[var(--cc-text-muted)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingDoc}
                className="rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] hover:bg-[#D99F00] disabled:opacity-50"
              >
                {savingDoc ? 'Menyimpan…' : 'Arsipkan Dokumen'}
              </button>
            </div>
          </form>
      </AnimatedDialog>
    </CommandCenterShell>
  );
}
