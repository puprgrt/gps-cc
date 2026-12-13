'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Flame,
  HelpCircle,
  Layers,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  Wrench,
} from 'lucide-react';
import type { AnomalyItem, PuriAiMode, PuriScopeDescription } from '@/lib/puriAiRbac';
import type { SimasetAssetRecord } from '@/domain/simaset';
import { AnimatePresence, motion } from 'motion/react';
import { CommandCenterShell } from '@/components/command-center/CommandCenterShell';
import {
  CcEmptyState,
  CcMetricCard,
  CcPanel,
  CcStatusBadge,
  formatNumber,
} from '@/components/command-center/CommandCenterPrimitives';
import { useCommandCenterData } from '@/components/command-center/useCommandCenterData';
import { StaggerGroup, StaggerItem, useMotionPreferences } from '@/components/motion';
import { ENTRANCE_VARIANTS, TRANSITION_PRESETS } from '@/lib/motion';

interface WorkspaceStatus {
  scope: PuriScopeDescription;
  metrics: {
    assetsCount: number;
    criticalAssetsCount: number;
    incidentsCount: number;
    activeIncidentsCount: number;
    packagesCount: number;
    delayedPackagesCount: number;
    plansCount: number;
  };
  anomalies: AnomalyItem[];
}

interface ExecutionResult {
  mode: PuriAiMode;
  responseText: string;
  scope: PuriScopeDescription;
  matchedAssets: SimasetAssetRecord[];
  anomalies: AnomalyItem[];
  ragSources: Array<{ id: string; title: string; bidang: string; snippet: string }>;
  metrics: {
    totalScopedAssets: number;
    totalScopedIncidents: number;
    totalScopedPackages: number;
    totalScopedPlans: number;
  };
}

const MODES: Array<{
  id: PuriAiMode;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  placeholder: string;
  presets: string[];
}> = [
  {
    id: 'sop_qa',
    label: 'Tanya Jawab SOP & Regulasi',
    shortDesc: 'Regulasi PP 16/2021, Perda No. 1/2024, PBG, SLF, KRK, Peil Banjir & Rumija',
    icon: HelpCircle,
    placeholder: 'Tanyakan persyaratan PBG hunian, rekomendasi peil banjir, sempadan jalan…',
    presets: [
      'Apa saja syarat rekomendasi peil banjir Bidang SDA?',
      'Jelaskan syarat PBG hunian tidak sederhana di SIMBG',
      'Bagaimana alur rekomendasi teknis pemanfaatan Rumija Bina Marga?',
    ],
  },
  {
    id: 'complaint_analysis',
    label: 'Analisis Pengaduan',
    shortDesc: 'Tren laporan warga, prioritas penanganan, dan klaster berulang',
    icon: TrendingDown,
    placeholder: 'Minta analisis pengaduan kritis, sebaran kecamatan terpadat, atau klaster laporan berulang…',
    presets: [
      'Analisis keluhan warga terbanyak minggu ini dan status penanganannya',
      'Sebutkan kecamatan dengan laporan jalan berlubang terbanyak',
      'Evaluasi kepatuhan SLA untuk pengaduan prioritas KRITIS',
    ],
  },
  {
    id: 'bidang_summary',
    label: 'Ringkasan Laporan Bidang',
    shortDesc: 'Kompilasi progres kegiatan, beban tiket aktif, dan performa bidang',
    icon: FileSpreadsheet,
    placeholder: 'Minta ringkasan performa teknis bidang yang boleh Anda akses…',
    presets: [
      'Buat ringkasan capaian fisik dan pengaduan bidang Bina Marga',
      'Ringkas status infrastruktur irigasi dan bendung Bidang SDA',
      'Paparkan beban kerja dan kesiapan operasional bidang teknis',
    ],
  },
  {
    id: 'damage_analysis',
    label: 'Analisis Kerusakan Infrastruktur',
    shortDesc: 'Tingkat keparahan kerusakan aset berat/kritis dan urgensi struktural',
    icon: Flame,
    placeholder: 'Analisis kerusakan jembatan Leuwidaun atau segmen jalan Cikajang…',
    presets: [
      'Identifikasi seluruh aset berstatus KRITIS dan risiko strukturalnya',
      'Analisis tingkat kerusakan pada ruas jalan Garut - Cikajang',
      'Rekomendasikan tindakan mitigasi darurat gerusan abutmen jembatan',
    ],
  },
  {
    id: 'maintenance_priority',
    label: 'Prioritas Pemeliharaan',
    shortDesc: 'Perangkingan kebutuhan perbaikan berdasarkan kondisi & estimasi anggaran',
    icon: Wrench,
    placeholder: 'Urutkan prioritas pemeliharaan aset terdesak dengan estimasi anggarannya…',
    presets: [
      'Tampilkan 5 aset dengan skor prioritas pemeliharaan tertinggi',
      'Hitung estimasi kebutuhan anggaran pemeliharaan jalan rusak berat',
      'Cocokkan rekomendasi pemeliharaan dengan ketersediaan paket DPA 2026',
    ],
  },
  {
    id: 'nl_asset_search',
    label: 'Pencarian Aset Bahasa Alami',
    shortDesc: 'Cari aset infrastruktur memakai kata kunci fleksibel, kondisi, dan wilayah',
    icon: Search,
    placeholder: 'Cari jembatan rangka baja di Tarogong, saluran irigasi rusak di Banyuresmi…',
    presets: [
      'Cari ruas jalan kabupaten rusak berat di Cikajang',
      'Temukan bendung irigasi kondisi baik di Karangpawitan',
      'Tampilkan reservoir air bersih SPAM di Bayongbong',
    ],
  },
  {
    id: 'leadership_report',
    label: 'Penyusunan Laporan Pimpinan',
    shortDesc: 'Draf Nota Dinas / Laporan Eksekutif untuk Kepala Dinas PUPR / Bupati Garut',
    icon: FileText,
    placeholder: 'Susun laporan mingguan eksekutif penanganan infrastruktur untuk Kepala Dinas…',
    presets: [
      'Susun draf laporan pimpinan terkait progres fisik dan penanganan pengaduan',
      'Buat nota dinas tindak lanjut paket pekerjaan deviasi kritis',
      'Draf laporan eksekutif kesiapan infrastruktur menjelang musim hujan',
    ],
  },
  {
    id: 'anomaly_detection',
    label: 'Deteksi Anomali & Keterlambatan',
    shortDesc: 'Tiket lewat batas SLA, deviasi progres fisik kurva-S, dan anomali data',
    icon: ShieldAlert,
    placeholder: 'Pindai pekerjaan terlambat, deviasi anggaran, dan aset kritis tanpa jadwal…',
    presets: [
      'Pindai seluruh anomali tiket yang melewati batas waktu SLA',
      'Deteksi paket pekerjaan yang mengalami deviasi progres fisik >= 5%',
      'Cari aset berstatus rusak berat namun belum masuk agenda pemeliharaan',
    ],
  },
];

export default function PuriAiWorkspace() {
  const { isMinimal } = useMotionPreferences();
  const { data, refreshing, lastUpdated, reload } = useCommandCenterData({
    refreshIntervalMs: 45000,
  });

  const [workspaceStatus, setWorkspaceStatus] = useState<WorkspaceStatus | null>(null);
  const [selectedMode, setSelectedMode] = useState<PuriAiMode>('sop_qa');
  const [prompt, setPrompt] = useState(MODES[0].presets[0]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ExecutionResult | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/puri-ai', { cache: 'no-store' });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: WorkspaceStatus;
      };
      if (res.ok && json.success && json.data) {
        setWorkspaceStatus(json.data);
      }
    } catch {
      // Ignore silent error
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  async function handleExecute(customPrompt?: string) {
    const textToRun = (customPrompt ?? prompt).trim();
    if (!textToRun) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/puri-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: selectedMode,
          prompt: textToRun,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        data?: ExecutionResult;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Gagal memproses analisis PURI AI.');
      }
      setResult(json.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kegagalan komunikasi.');
    } finally {
      setLoading(false);
    }
  }

  function handleSelectMode(m: PuriAiMode) {
    setSelectedMode(m);
    const def = MODES.find((item) => item.id === m);
    if (def && def.presets[0]) {
      setPrompt(def.presets[0]);
    }
  }

  function handleCopy() {
    if (!result?.responseText) return;
    void navigator.clipboard.writeText(result.responseText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  const currentModeMeta = MODES.find((m) => m.id === selectedMode) || MODES[0];
  const scope = workspaceStatus?.scope || result?.scope;
  const metrics = workspaceStatus?.metrics;
  const anomalies = workspaceStatus?.anomalies || [];

  return (
    <CommandCenterShell
      title="PURI AI – Asisten Cerdas Dinas PUPR Kabupaten Garut"
      subtitle="Analisis kecerdasan buatan berbasis SOP, regulasi ke-PU-an, SIMASET, dan pengendalian anggaran dengan pembatasan hak akses data (RBAC) ketat."
      dataSource={data.dataSource}
      lastUpdated={lastUpdated}
      refreshing={refreshing}
      onRefresh={() => {
        void reload();
        void loadStatus();
      }}
    >
      <div className="space-y-4">
        {/* Prominent RBAC Scoping Banner */}
        {scope && (
          <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3.5 text-xs text-[var(--cc-text)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#0F4C81] text-[#F4B400]">
                  <Shield size={15} />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-[var(--cc-text)]">
                      Cakupan Akses Data: {scope.label}
                    </span>
                    <span className="rounded bg-[var(--cc-surface)] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F4B400]">
                      {scope.scopeType}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--cc-text-muted)]">
                    PURI AI hanya menganalisis dokumen dan rekam jejak yang diizinkan untuk profil akun Anda (Role:{' '}
                    <strong>{data.actor?.role || 'operator'}</strong>, Bidang:{' '}
                    <strong>{data.actor?.bidang || 'PUPR'}</strong>).
                  </p>
                </div>
              </div>

              {metrics && (
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--cc-text-secondary)] tabular-nums">
                  <span>Aset: <strong>{metrics.assetsCount}</strong></span>
                  <span>Pengaduan: <strong>{metrics.incidentsCount}</strong></span>
                  <span>Paket: <strong>{metrics.packagesCount}</strong></span>
                  <span>DPA: <strong>{metrics.plansCount}</strong></span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Top Metric Cards */}
        <StaggerGroup className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StaggerItem>
            <CcMetricCard
              label="Aset Terjangkau AI"
              value={formatNumber(metrics?.assetsCount ?? data.assets.length)}
              numericValue={metrics?.assetsCount ?? data.assets.length}
              helper={`${formatNumber(metrics?.criticalAssetsCount ?? 0)} kondisi kritis/rusak berat`}
              tone="blue"
              icon={<Layers size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Pengaduan Terpantau"
              value={formatNumber(metrics?.incidentsCount ?? data.stats.total)}
              numericValue={metrics?.incidentsCount ?? data.stats.total}
              helper={`${formatNumber(metrics?.activeIncidentsCount ?? data.stats.active)} tiket aktif penanganan`}
              tone="gold"
              icon={<TrendingDown size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Paket Pekerjaan"
              value={formatNumber(metrics?.packagesCount ?? 4)}
              numericValue={metrics?.packagesCount ?? 4}
              helper={`${formatNumber(metrics?.delayedPackagesCount ?? 1)} paket deviasi fisik`}
              tone="green"
              icon={<FileSpreadsheet size={18} />}
            />
          </StaggerItem>
          <StaggerItem>
            <CcMetricCard
              label="Anomali Terdeteksi"
              value={formatNumber(anomalies.length)}
              numericValue={anomalies.length}
              helper="SLA terlewat, deviasi kurva-S, aset darurat"
              tone={anomalies.length > 0 ? 'red' : 'green'}
              icon={<AlertTriangle size={18} />}
            />
          </StaggerItem>
        </StaggerGroup>

        <AnimatePresence>
          {errorMsg && (
            <motion.div
              key="puri-err"
              role="alert"
              variants={isMinimal ? ENTRANCE_VARIANTS.fadeOnly : ENTRANCE_VARIANTS.fadeUp}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={TRANSITION_PRESETS.micro}
              className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-[var(--cc-pupr-red)]"
            >
              {errorMsg}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 8-Mode Capability Switcher */}
        <CcPanel
          title="8 Kemampuan Cerdas PURI AI"
          description="Pilih salah satu spesialisasi analitik ke-PU-an untuk mengaktifkan pemrosesan data kontekstual."
        >
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {MODES.map((m) => {
              const Icon = m.icon;
              const active = selectedMode === m.id;
              return (
                <motion.button
                  key={m.id}
                  type="button"
                  whileHover={isMinimal ? undefined : { y: -2 }}
                  whileTap={isMinimal ? undefined : { scale: 0.99 }}
                  transition={TRANSITION_PRESETS.micro}
                  onClick={() => handleSelectMode(m.id)}
                  className={`relative flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? 'border-[#F4B400] bg-[#0F4C81]/30'
                      : 'border-[var(--cc-border)] bg-[var(--cc-surface-2)] hover:border-[var(--cc-border-strong)]'
                  }`}
                >
                  {active && !isMinimal && (
                    <motion.span
                      layoutId="puri-ai-mode-highlight"
                      transition={TRANSITION_PRESETS.morph}
                      className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-[#F4B400]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="relative z-10 flex w-full items-center justify-between gap-2">
                    <span
                      className={`grid h-7 w-7 place-items-center rounded-lg transition-colors ${
                        active ? 'bg-[#F4B400] text-[#071326]' : 'bg-[var(--cc-surface)] text-[var(--cc-text-muted)]'
                      }`}
                    >
                      <Icon size={14} />
                    </span>
                    {active && (
                      <span className="font-mono text-[9px] font-extrabold uppercase text-[#F4B400]">
                        AKTIF
                      </span>
                    )}
                  </div>
                  <p className="relative z-10 mt-2 text-xs font-extrabold text-[var(--cc-text)]">{m.label}</p>
                  <p className="relative z-10 mt-1 line-clamp-2 text-[11px] text-[var(--cc-text-muted)]">
                    {m.shortDesc}
                  </p>
                </motion.button>
              );
            })}
          </div>

          {/* Prompt Workspace */}
          <div className="mt-4 space-y-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--cc-text)]">
                <Sparkles size={14} className="text-[#F4B400]" /> {currentModeMeta.label}
              </span>
              <span className="text-[11px] text-[var(--cc-text-muted)]">
                Model: <strong>gemini-4-hydrogen</strong> (Telemetry Header: aistudio-build)
              </span>
            </div>

            {/* Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[var(--cc-text-muted)]">Contoh Kueri:</span>
              {currentModeMeta.presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setPrompt(p);
                    void handleExecute(p);
                  }}
                  className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2.5 py-1 text-[11px] text-[var(--cc-text-secondary)] transition hover:border-[#F4B400] hover:text-[var(--cc-text)]"
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Prompt Input */}
            <div className="space-y-2">
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={currentModeMeta.placeholder}
                className="w-full rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface)] p-3 text-xs text-[var(--cc-text)] outline-none placeholder:text-[var(--cc-text-faint)]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--cc-text-faint)]">
                  Data otomatis disaring berdasarkan kewenangan role Anda sebelum diproses oleh model AI.
                </span>
                <button
                  type="button"
                  disabled={loading || !prompt.trim()}
                  onClick={() => void handleExecute()}
                  data-testid="cc-puri-ai-send-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4B400] px-4 py-2 text-xs font-extrabold text-[#071326] transition hover:bg-[#D99F00] disabled:opacity-50"
                >
                  {loading ? (
                    'Menganalisis Data PUPR…'
                  ) : (
                    <>
                      <Send size={13} /> Kirim Analisis
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </CcPanel>

        {/* Execution Output Panel */}
        <AnimatePresence mode="wait">
          {result ? (
            <motion.div
              key={`${result.mode}-${result.responseText.slice(0, 24)}`}
              variants={isMinimal ? ENTRANCE_VARIANTS.fadeOnly : ENTRANCE_VARIANTS.fadeUp}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={TRANSITION_PRESETS.page}
              className="grid gap-4 xl:grid-cols-12"
            >
              <CcPanel
                title={`Hasil Analisis PURI AI · ${result.mode.toUpperCase().replaceAll('_', ' ')}`}
                description={`Dihasilkan berdasarkan ${result.metrics.totalScopedAssets} aset dan ${result.metrics.totalScopedIncidents} tiket dalam izin akses Anda.`}
                className="xl:col-span-8"
                action={
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--cc-border)] bg-[var(--cc-surface-2)] px-2.5 py-1 text-xs font-bold text-[var(--cc-text-secondary)] hover:border-[#F4B400] hover:text-[var(--cc-text)]"
                  >
                    {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    <span>{copied ? 'Tersalin' : 'Salin Teks'}</span>
                  </button>
                }
              >
                <div className="prose prose-invert max-w-none space-y-3 whitespace-pre-wrap rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] p-4 text-xs leading-relaxed text-[var(--cc-text)]">
                  {result.responseText}
                </div>

                {/* Matched Assets Carousel/List */}
                {result.matchedAssets.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#F4B400]">
                      <Layers size={13} /> Aset Terkait ({result.matchedAssets.length} unit)
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {result.matchedAssets.map((asset) => (
                        <div
                          key={asset.id}
                          className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] p-3 text-xs transition hover:border-[var(--cc-border-strong)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-[#F4B400]">
                              {asset.asset_code}
                            </span>
                            <CcStatusBadge status={asset.condition} />
                          </div>
                          <p className="mt-1 font-extrabold text-[var(--cc-text)]">{asset.name}</p>
                          <p className="mt-0.5 text-[11px] text-[var(--cc-text-muted)]">
                            {asset.asset_type_label} · Kec. {asset.district || 'Garut'}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between border-t border-[var(--cc-border)] pt-2">
                            <span className="font-mono text-[10px] text-[var(--cc-text-faint)]">
                              {asset.permanent_id}
                            </span>
                            <Link
                              href={`/command-center/pusat-infrastruktur?asset=${encodeURIComponent(asset.id)}`}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--cc-pupr-sky)] hover:underline"
                            >
                              Buka di SIMASET <ExternalLink size={10} />
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CcPanel>

              {/* Sidebar Sources & Anomalies */}
              <div className="space-y-4 xl:col-span-4">
                <CcPanel
                  title="Rujukan SOP & Regulasi Resmi"
                  description="Kutipan dasar hukum dan persyaratan operasional PUPR Garut."
                >
                  {result.ragSources.length > 0 ? (
                    <div className="divide-y divide-[var(--cc-border)]">
                      {result.ragSources.map((s) => (
                        <div key={s.id} className="py-2.5 text-xs first:pt-0 last:pb-0">
                          <p className="font-extrabold text-[var(--cc-text)]">{s.title}</p>
                          <span className="mt-0.5 inline-block rounded bg-[var(--cc-surface-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--cc-pupr-sky)]">
                            {s.bidang}
                          </span>
                          <p className="mt-1 text-[11px] text-[var(--cc-text-muted)]">{s.snippet}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <CcEmptyState
                      icon={<HelpCircle size={18} />}
                      title="Tidak ada rujukan SOP spesifik"
                      description="Analisis ini lebih berfokus pada data numerik aset atau pengaduan warga."
                    />
                  )}
                </CcPanel>

                <CcPanel
                  title="Deteksi Anomali Relevan"
                  description="Temuan deviasi yang memerlukan atensi pejabat berwenang."
                >
                  {result.anomalies.length > 0 ? (
                    <div className="space-y-2">
                      {result.anomalies.slice(0, 4).map((a) => (
                        <div
                          key={a.id}
                          className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-[var(--cc-text)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[var(--cc-pupr-red)]">{a.title}</span>
                            <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--cc-pupr-red)]">
                              {a.severity}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[var(--cc-text-muted)]">{a.detail}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-[var(--cc-pupr-green)]">
                      <CheckCircle2 size={16} />
                      <span>Tidak ada anomali kritis dalam cakupan data ini.</span>
                    </div>
                  )}
                </CcPanel>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="puri-empty"
              variants={ENTRANCE_VARIANTS.fadeOnly}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={TRANSITION_PRESETS.micro}
            >
              <CcPanel title="Ruang Kerja Asisten Cerdas PURI">
                <CcEmptyState
                  icon={<Bot size={24} />}
                  title="Pilih salah satu mode di atas dan ajukan pertanyaan"
                  description="PURI AI terintegrasi dengan SIMASET, buku tarif retribusi daerah Perda No. 1/2024, SOP SIMBG PBG/SLF, dan realisasi anggaran fisik Dinas PUPR Garut."
                />
              </CcPanel>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </CommandCenterShell>
  );
}
