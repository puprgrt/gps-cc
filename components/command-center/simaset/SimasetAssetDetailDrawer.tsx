'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ENTRANCE_VARIANTS,
  TRANSITION_PRESETS,
  getMinimalVariants,
  resolveTransition,
} from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { AnimatedDrawer } from '@/components/ui/animated-dialog';
import { MorphingPanel } from '@/components/ui/morphing-panel';
import { CollapsibleSection, StatusIndicator } from '@/components/motion/MotionPrimitives';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Building2,
  CalendarClock,
  ClipboardCheck,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  History,
  ImagePlus,
  Loader2,
  MapPin,
  Navigation,
  Printer,
  QrCode,
  Upload,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AssetCondition,
  AssetReferenceItem,
  SimasetAssetRecord,
  SimasetDocumentRecord,
  SimasetInspectionRecord,
  SimasetMaintenanceRecord,
  SimasetWaReportRecord,
} from '@/domain/simaset';
import {
  ASSET_CONDITION_META,
  ASSET_GROUP_META,
  CONDITION_ORDER,
  OPERATIONAL_STATUS_LABELS,
  normalizeAssetCondition,
  normalizeAssetGroup,
} from '@/lib/simasetCore';
import {
  buildPermanentAssetDossier,
  type PermanentAssetDossierSummary,
} from '@/lib/simasetLifecycle';
import type { CommandCenterIncidentRecord } from '@/lib/commandCenterAnalytics';

interface SimasetAssetDetailDrawerProps {
  assetId: string | null;
  fallbackAsset?: SimasetAssetRecord | null;
  actorRole?: string;
  canManage?: boolean;
  references?: AssetReferenceItem[];
  onClose: () => void;
  onFocusMap?: (asset: SimasetAssetRecord) => void;
  onEditAsset?: (asset: SimasetAssetRecord) => void;
  onCreateMaintenance?: (asset: SimasetAssetRecord) => void;
  onRefreshParent?: () => Promise<void>;
}

interface LoadedAssetDetail {
  id: string;
  asset: SimasetAssetRecord;
  documents: SimasetDocumentRecord[];
  inspections: SimasetInspectionRecord[];
  maintenance: SimasetMaintenanceRecord[];
  waReports: SimasetWaReportRecord[];
  linkedIncidents: CommandCenterIncidentRecord[];
  dossier?: PermanentAssetDossierSummary;
}

type DrawerSectionTab = 'ringkasan' | 'riwayat' | 'foto' | 'anggaran';

export function SimasetAssetDetailDrawer({
  assetId,
  fallbackAsset,
  canManage = false,
  onClose,
  onFocusMap,
  onEditAsset,
  onCreateMaintenance,
  onRefreshParent,
}: SimasetAssetDetailDrawerProps) {
  const { isMinimal } = useMotionPreferences();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const qrBoxRef = useRef<HTMLDivElement | null>(null);

  const [sectionTab, setSectionTab] = useState<DrawerSectionTab>('ringkasan');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LoadedAssetDetail | null>(null);

  // Document & Before/After uploader state
  const [docCategory, setDocCategory] = useState('FOTO_SEBELUM');
  const [workPhase, setWorkPhase] = useState<'SEBELUM' | 'PROSES' | 'SESUDAH' | 'DOKUMEN'>('SEBELUM');
  const [selectedMaintId, setSelectedMaintId] = useState('');
  const [docCaption, setDocCaption] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Inspection form state
  const [showInspectForm, setShowInspectForm] = useState(false);
  const [inspCondition, setInspCondition] = useState<AssetCondition>('GOOD');
  const [inspDamageScore, setInspDamageScore] = useState('15');
  const [inspPeriod, setInspPeriod] = useState(`BERKALA_${new Date().getUTCFullYear()}`);
  const [inspNextDue, setInspNextDue] = useState('');
  const [inspNotes, setInspNotes] = useState('');
  const [submittingInsp, setSubmittingInsp] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadDetail = useCallback(async (id: string) => {
    setLoadingId(id);
    try {
      const res = await fetch(`/api/command-center/assets/${encodeURIComponent(id)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          data?: {
            asset: SimasetAssetRecord;
            documents: SimasetDocumentRecord[];
            inspections: SimasetInspectionRecord[];
            maintenance?: SimasetMaintenanceRecord[];
            waReports?: SimasetWaReportRecord[];
            linkedIncidents?: CommandCenterIncidentRecord[];
            dossier?: PermanentAssetDossierSummary;
          };
        };
        if (json.success && json.data) {
          setDetail({
            id,
            asset: json.data.asset,
            documents: json.data.documents || [],
            inspections: json.data.inspections || [],
            maintenance: json.data.maintenance || [],
            waReports: json.data.waReports || [],
            linkedIncidents: json.data.linkedIncidents || [],
            dossier: json.data.dossier,
          });
        }
      }
    } finally {
      setLoadingId((prev) => (prev === id ? null : prev));
    }
  }, []);

  useEffect(() => {
    if (!assetId) return;
    const timer = window.setTimeout(() => {
      setFeedback(null);
      setShowInspectForm(false);
      setSectionTab('ringkasan');
      void loadDetail(assetId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [assetId, loadDetail]);

  const scopedDetail = detail?.id === assetId ? detail : null;
  const activeAsset = scopedDetail?.asset || fallbackAsset || null;
  const documents = useMemo(() => scopedDetail?.documents || [], [scopedDetail]);
  const inspections = useMemo(() => scopedDetail?.inspections || [], [scopedDetail]);
  const maintenanceList = useMemo(() => scopedDetail?.maintenance || [], [scopedDetail]);
  const waReports = useMemo(() => scopedDetail?.waReports || [], [scopedDetail]);
  const linkedIncidents = useMemo(() => scopedDetail?.linkedIncidents || [], [scopedDetail]);

  const dossier = useMemo(() => {
    if (scopedDetail?.dossier) return scopedDetail.dossier;
    if (!activeAsset) return null;
    return buildPermanentAssetDossier({
      asset: activeAsset,
      inspections,
      documents,
      maintenance: maintenanceList,
      waReports,
    });
  }, [scopedDetail, activeAsset, inspections, documents, maintenanceList, waReports]);

  const feedbackVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.fadeUp)
    : ENTRANCE_VARIANTS.fadeUp;

  const loading = Boolean(assetId) && loadingId === assetId && !activeAsset;
  const condCode = normalizeAssetCondition(activeAsset?.condition);
  const condMeta = ASSET_CONDITION_META[condCode];
  const groupCode = normalizeAssetGroup(activeAsset?.asset_group, activeAsset?.asset_type);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://gps-cc.pupr.garutkab.go.id';
  const qrPassportUrl = activeAsset ? `${origin}/aset/${encodeURIComponent(activeAsset.asset_code)}` : '';

  const handleDownloadQrSvg = () => {
    if (!qrBoxRef.current || !activeAsset) return;
    const svg = qrBoxRef.current.querySelector('svg');
    if (!svg) return;
    const serializer = new XMLSerializer();
    const blob = new Blob([serializer.serializeToString(svg)], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `QR-${activeAsset.asset_code}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadFile = async (file: File) => {
    if (!activeAsset) return;
    setUploadingDoc(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('doc_category', docCategory);
      formData.append('work_phase', workPhase);
      if (selectedMaintId) formData.append('maintenance_id', selectedMaintId);
      if (docCaption.trim()) formData.append('caption', docCaption.trim());

      const res = await fetch(
        `/api/command-center/assets/${encodeURIComponent(activeAsset.id)}/documents`,
        {
          method: 'POST',
          body: formData,
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: SimasetDocumentRecord;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Gagal mengunggah berkas aset.');
      }

      setDocCaption('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({ type: 'ok', text: `Berkas "${file.name}" (${workPhase}) berhasil diunggah.` });
      await loadDetail(activeAsset.id);
      await onRefreshParent?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunggah berkas.',
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSubmitInspection = async () => {
    if (!activeAsset) return;
    setSubmittingInsp(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/command-center/assets/${encodeURIComponent(activeAsset.id)}/inspections`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            overall_condition: inspCondition,
            damage_score: Number(inspDamageScore) || undefined,
            inspection_period: inspPeriod.trim() || undefined,
            next_scheduled_at: inspNextDue || undefined,
            notes: inspNotes.trim() || undefined,
            auto_validate: canManage,
          }),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menyimpan laporan inspeksi.');
      }

      setInspNotes('');
      setShowInspectForm(false);
      setFeedback({ type: 'ok', text: 'Hasil inspeksi berkala & skor kerusakan berhasil dicatat.' });
      await loadDetail(activeAsset.id);
      await onRefreshParent?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan inspeksi.',
      });
    } finally {
      setSubmittingInsp(false);
    }
  };

  return (
    <AnimatedDrawer
      open={Boolean(assetId)}
      onClose={onClose}
      side="right"
      ariaLabel={activeAsset?.name ? `Detail Aset ${activeAsset.name}` : 'Detail Aset SIMASET'}
      panelClassName="w-full max-w-2xl"
    >
      <div className="h-full w-full bg-white shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 bg-[#0A2540] text-white">
          <div className="flex items-start gap-2.5 min-w-0">
            <Building2 className="w-5 h-5 text-[#F4B400] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-bold text-[#F4B400]">
                  {activeAsset?.asset_code || assetId}
                </span>
                {dossier && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                    ID Permanen: {dossier.permanentId}
                  </span>
                )}
              </div>
              <h3 className="mt-0.5 text-sm font-extrabold text-white truncate">
                {activeAsset?.name || 'Memuat Detail Aset…'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer transition-transform active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Sub-Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50 px-4 py-2 overflow-x-auto">
          {(
            [
              ['ringkasan', 'Identitas & QR', QrCode],
              ['riwayat', 'Riwayat & Inspeksi', History],
              ['foto', `Sebelum/Sesudah (${documents.length})`, ImagePlus],
              ['anggaran', 'Program & Terhubung', Wallet],
            ] as const
          ).map(([id, label, Icon]) => {
            const isActive = sectionTab === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`drawer-tab-${id}`}
                onClick={() => setSectionTab(id)}
                className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId={isMinimal ? undefined : 'simaset-drawer-tab'}
                    transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                    className="absolute inset-0 rounded-lg bg-[#0F4C81]"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs text-slate-700">
          {loading && (
            <div className="flex items-center gap-2 py-8 justify-center text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Memuat paspor aset permanen…
            </div>
          )}

          <AnimatePresence>
            {feedback && (
              <motion.div
                key={feedback.text}
                variants={feedbackVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className={`rounded-xl border px-3 py-2 text-xs ${
                  feedback.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {feedback.text}
              </motion.div>
            )}
          </AnimatePresence>

          <MorphingPanel activeKey={sectionTab} variant="fadeOnly" className="space-y-4">
          {activeAsset && dossier && sectionTab === 'ringkasan' && (
            <>
              {/* Status & Damage Grade Strip */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-1 font-bold text-slate-700">
                  {ASSET_GROUP_META[groupCode].shortLabel}
                </span>
                <span className="rounded bg-slate-100 px-2 py-1 text-slate-600">
                  {activeAsset.asset_type_label || activeAsset.asset_type}
                </span>
                <StatusIndicator statusKey={condCode}>
                  <span
                    className="rounded px-2 py-1 font-extrabold"
                    style={{ color: condMeta.color, backgroundColor: `${condMeta.color}20` }}
                  >
                    {condMeta.label}
                  </span>
                </StatusIndicator>
                <span className="rounded bg-slate-900 px-2 py-1 font-mono text-[11px] font-bold text-white tabular-nums">
                  Kerusakan {dossier.damage.damageScore}%
                </span>
              </div>

              {/* QR Code Permanent Identity Card */}
              <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-12">
                <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-3 sm:col-span-4">
                  <div ref={qrBoxRef}>
                    <QRCodeSVG value={qrPassportUrl} size={112} level="M" />
                  </div>
                  <p className="mt-1.5 font-mono text-[10px] font-bold text-slate-600">
                    {activeAsset.asset_code}
                  </p>
                </div>
                <div className="space-y-2 sm:col-span-8">
                  <div>
                    <p className="font-bold text-slate-900">QR Code Identitas Permanen Aset</p>
                    <p className="text-[11px] text-slate-600">
                      Satu kode permanen mengikat seluruh riwayat inspeksi, kerusakan, foto
                      sebelum/sesudah, laporan WhatsApp, dan realisasi anggaran.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2 text-[11px]">
                    <p className="text-slate-500">Penilaian Kondisi &amp; Rekomendasi</p>
                    <p className="font-bold text-slate-900">{dossier.damage.damageGradeLabel}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadQrSvg}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Download className="w-3 h-3" /> Unduh QR SVG
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" /> Cetak Tag
                    </button>
                    <Link
                      href={`/aset/${encodeURIComponent(activeAsset.asset_code)}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C81] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#0B3A63]"
                    >
                      Paspor QR Publik <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              </div>

              {/* Location & Schedule Info */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <MapPin className="w-4 h-4 text-[#0F4C81] shrink-0" />
                  Kec. {activeAsset.district || 'Garut'}
                  {activeAsset.village ? `, Desa ${activeAsset.village}` : ''}
                </p>
                {activeAsset.address && <p className="text-slate-600">{activeAsset.address}</p>}
                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                  Geometri: {activeAsset.geometry_type} · ({activeAsset.latitude.toFixed(5)},{' '}
                  {activeAsset.longitude.toFixed(5)})
                  {activeAsset.length_m
                    ? ` · Panjang ${Math.round(activeAsset.length_m).toLocaleString('id-ID')} m`
                    : ''}
                  {activeAsset.area_m2
                    ? ` · Luas ${Math.round(activeAsset.area_m2).toLocaleString('id-ID')} m²`
                    : ''}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                  <span className="text-slate-600">
                    Status:{' '}
                    <strong>
                      {OPERATIONAL_STATUS_LABELS[activeAsset.operational_status] ||
                        activeAsset.operational_status}
                    </strong>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold ${
                      dossier.schedule.status === 'TERLAMBAT'
                        ? 'bg-red-100 text-red-700'
                        : dossier.schedule.status === 'MENDEKATI_JATUH_TEMPO'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    <CalendarClock className="w-3 h-3" />
                    Inspeksi Berkala ({dossier.schedule.intervalDays} hr): {dossier.schedule.status}
                  </span>
                </div>
              </div>

              {Object.keys(activeAsset.technical_attributes || {}).length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-800">Atribut Teknis &amp; Register KIB</h4>
                  <div className="grid grid-cols-2 gap-2">
                    {activeAsset.register_number && (
                      <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                        <p className="text-[10px] uppercase tracking-wide text-slate-400">
                          No. Register KIB
                        </p>
                        <p className="font-mono font-semibold text-slate-800">
                          {activeAsset.register_number}
                        </p>
                      </div>
                    )}
                    {Object.entries(activeAsset.technical_attributes).map(([k, v]) => (
                      <div key={k} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                        <p className="text-[10px] uppercase tracking-wide text-slate-400">
                          {k.replace(/_/g, ' ')}
                        </p>
                        <p className="font-semibold text-slate-800 truncate">{String(v)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {activeAsset && dossier && sectionTab === 'riwayat' && (
            <>
              {/* Year-by-year Condition Chart */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900">
                    Tren Kondisi Aset Tahun ke Tahun (Skor Kesehatan 0–100)
                  </h4>
                  <span className="font-mono text-[11px] font-bold text-[#0F4C81]">
                    {dossier.yearlyHistory.length} Tahun
                  </span>
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dossier.yearlyHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="condition_score"
                        name="Skor Kesehatan"
                        stroke="#0F4C81"
                        fill="#0F4C81"
                        fillOpacity={0.18}
                        strokeWidth={2}
                        isAnimationActive={!isMinimal}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                  {dossier.yearlyHistory.map((yr) => (
                    <div key={yr.year} className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]">
                      <div>
                        <span className="font-mono font-bold text-slate-900">{yr.year}</span>
                        <span className="ml-2 font-semibold text-slate-700">{yr.condition}</span>
                        {yr.notes && <p className="text-slate-500">{yr.notes}</p>}
                      </div>
                      <span className="font-mono font-bold text-slate-800 tabular-nums">
                        {yr.condition_score}/100 ({yr.damage_pct}% rusak)
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Periodic Inspection Section */}
              <div className="space-y-2 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4 text-[#0F4C81]" />
                    Inspeksi Berkala Lapangan ({inspections.length})
                  </h4>
                  {canManage && (
                    <button
                      type="button"
                      data-testid="drawer-open-inspect-btn"
                      onClick={() => setShowInspectForm((v) => !v)}
                      className="rounded-lg bg-[#0F4C81] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#0B3A63] cursor-pointer"
                    >
                      {showInspectForm ? 'Tutup Form' : '+ Catat Inspeksi Berkala'}
                    </button>
                  )}
                </div>

                <CollapsibleSection open={showInspectForm}>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] font-semibold text-slate-700">
                        Kondisi Fisik
                        <select
                          value={inspCondition}
                          onChange={(e) => setInspCondition(e.target.value as AssetCondition)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        >
                          {CONDITION_ORDER.filter((c) => c !== 'UNKNOWN').map((c) => (
                            <option key={c} value={c}>
                              {ASSET_CONDITION_META[c].label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[11px] font-semibold text-slate-700">
                        Tingkat Kerusakan (%)
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={inspDamageScore}
                          onChange={(e) => setInspDamageScore(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-700">
                        Periode Inspeksi
                        <input
                          type="text"
                          value={inspPeriod}
                          onChange={(e) => setInspPeriod(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-700">
                        Jadwal Inspeksi Berikutnya
                        <input
                          type="date"
                          value={inspNextDue}
                          onChange={(e) => setInspNextDue(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      value={inspNotes}
                      onChange={(e) => setInspNotes(e.target.value)}
                      placeholder="Temuan kondisi fisik dan kebutuhan rehabilitasi di lapangan…"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={submittingInsp}
                      onClick={() => void handleSubmitInspection()}
                      className="w-full rounded-lg bg-[#0F4C81] px-3 py-2 text-xs font-bold text-white hover:bg-[#0B3A63] disabled:opacity-50 cursor-pointer transition-transform active:scale-[0.99]"
                    >
                      {submittingInsp ? 'Menyimpan…' : 'Simpan Hasil Inspeksi Berkala'}
                    </button>
                  </div>
                </CollapsibleSection>

                {inspections.map((insp) => (
                  <div key={insp.id} className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">{insp.inspector_name}</span>
                      <span className="font-mono text-[10px] font-bold text-slate-500">
                        {insp.overall_condition} ({insp.damage_score ?? 0}%) · {insp.validation_status}
                      </span>
                    </div>
                    {insp.notes && <p className="text-slate-600 mt-1">{insp.notes}</p>}
                  </div>
                ))}
              </div>
            </>
          )}

          {activeAsset && dossier && sectionTab === 'foto' && (
            <>
              {/* Side-by-Side Before & After Comparison */}
              <div className="space-y-2.5">
                <h4 className="font-bold text-slate-900">
                  Dokumentasi Foto Sebelum &amp; Sesudah Pekerjaan ({dossier.beforeAfterPairs.length})
                </h4>
                {dossier.beforeAfterPairs.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                    Belum ada pasangan foto Sebelum/Sesudah pekerjaan. Unggah foto di bawah dengan memilih fase SEBELUM atau SESUDAH.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {dossier.beforeAfterPairs.map((pair) => (
                      <div key={pair.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="mb-2 font-bold text-slate-900">{pair.title}</p>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="rounded-lg border border-slate-200 bg-white p-2">
                            <span className="inline-block mb-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              SEBELUM
                            </span>
                            {pair.beforeUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={pair.beforeUrl}
                                alt="Sebelum pekerjaan"
                                className="h-28 w-full rounded object-cover bg-slate-100"
                              />
                            ) : (
                              <div className="grid h-28 place-items-center text-[11px] text-slate-400">
                                Belum diunggah
                              </div>
                            )}
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-white p-2">
                            <span className="inline-block mb-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              SESUDAH
                            </span>
                            {pair.afterUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={pair.afterUrl}
                                alt="Sesudah pekerjaan"
                                className="h-28 w-full rounded object-cover bg-slate-100"
                              />
                            ) : (
                              <div className="grid h-28 place-items-center text-[11px] text-slate-400">
                                Belum diunggah
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upload New Phase Document */}
              {canManage && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <p className="font-bold text-slate-800">Unggah Foto Pekerjaan / Dokumen Teknis</p>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={workPhase}
                      onChange={(e) => {
                        const val = e.target.value as 'SEBELUM' | 'PROSES' | 'SESUDAH' | 'DOKUMEN';
                        setWorkPhase(val);
                        if (val === 'SEBELUM') setDocCategory('FOTO_SEBELUM');
                        else if (val === 'SESUDAH') setDocCategory('FOTO_SESUDAH');
                        else if (val === 'PROSES') setDocCategory('FOTO_LAPANGAN');
                        else setDocCategory('DOKUMEN_KONTRAK');
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-800"
                    >
                      <option value="SEBELUM">Fase: SEBELUM Pekerjaan</option>
                      <option value="PROSES">Fase: PROSES Pengerjaan</option>
                      <option value="SESUDAH">Fase: SESUDAH Pekerjaan</option>
                      <option value="DOKUMEN">Dokumen / As-Built PDF</option>
                    </select>
                    <select
                      value={selectedMaintId}
                      onChange={(e) => setSelectedMaintId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-800"
                    >
                      <option value="">Tautkan ke Paket Pemeliharaan (Opsional)</option>
                      {maintenanceList.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={docCaption}
                    onChange={(e) => setDocCaption(e.target.value)}
                    placeholder="Keterangan foto (misal: Kondisi KM 14 sebelum overlay)…"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-800"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadFile(file);
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingDoc}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#0F4C81] bg-white px-3 py-2 text-xs font-bold text-[#0F4C81] hover:bg-sky-50 disabled:opacity-50 cursor-pointer"
                  >
                    {uploadingDoc ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {uploadingDoc ? 'Mengunggah Berkas…' : 'Pilih & Unggah Foto / PDF'}
                  </button>
                </div>
              )}

              {documents.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {documents.map((doc) => (
                    <a
                      key={doc.id}
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-lg border border-slate-200 bg-white p-2 hover:border-[#0F4C81]"
                    >
                      {doc.mime_type.startsWith('image/') ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={doc.url}
                          alt={doc.file_name}
                          className="h-24 w-full rounded object-cover mb-1.5 bg-slate-100"
                        />
                      ) : (
                        <div className="h-24 w-full rounded bg-slate-100 grid place-items-center mb-1.5">
                          <FileText className="w-6 h-6 text-[#0F4C81]" />
                        </div>
                      )}
                      <p className="truncate font-semibold text-slate-800 text-[11px]">
                        {doc.caption || doc.file_name}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {doc.work_phase || doc.doc_category}
                      </p>
                    </a>
                  ))}
                </div>
              )}
            </>
          )}

          {activeAsset && dossier && sectionTab === 'anggaran' && (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <h4 className="font-bold text-slate-900">Integrasi Program &amp; Anggaran Aset</h4>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <p className="text-slate-500">Kode &amp; Nama Program</p>
                    <p className="font-mono font-bold text-[#0F4C81]">
                      {activeAsset.program_code || '1.03.10.2.01'}
                    </p>
                    <p className="font-semibold text-slate-800">
                      {activeAsset.program_name || 'Program Infrastruktur PUPR'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <p className="text-slate-500">Pagu &amp; Komitmen Pemeliharaan</p>
                    <p className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                      Rp {Number(activeAsset.budget_pagu_rupiah || 0).toLocaleString('id-ID')}
                    </p>
                    <p className="text-slate-600 tabular-nums">
                      Terealisasi Jadwal: Rp {dossier.totalBudgetCommitted.toLocaleString('id-ID')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  Jejak Identitas Permanen Terhubung ({dossier.timelineEvents.length})
                </h4>
                {dossier.timelineEvents.map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">{ev.title}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {ev.type}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">{ev.subtitle}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  Laporan Pengaduan &amp; WhatsApp Terkait ({waReports.length + linkedIncidents.length})
                </h4>
                {waReports.map((w) => (
                  <div key={w.id} className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px]">
                    <p className="font-bold text-slate-900">
                      WA · {w.sender_name} ({w.verification_status})
                    </p>
                    <p className="text-slate-700 mt-0.5">{w.raw_text}</p>
                  </div>
                ))}
                {linkedIncidents.map((inc) => (
                  <div key={inc.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
                    <p className="font-mono font-bold text-[#0F4C81]">
                      {inc.ticket_number} · {inc.status}
                    </p>
                    <p className="font-semibold text-slate-900">{inc.title}</p>
                  </div>
                ))}
              </div>
            </>
          )}
          </MorphingPanel>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5 bg-slate-50">
          {activeAsset && onFocusMap && (
            <button
              type="button"
              onClick={() => onFocusMap(activeAsset)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-3 py-2 text-xs font-bold text-white hover:bg-[#0B3A63] cursor-pointer whitespace-nowrap transition-transform active:scale-95"
            >
              <Navigation className="w-3.5 h-3.5" /> Fokus Peta
            </button>
          )}
          {activeAsset && canManage && onEditAsset && (
            <button
              type="button"
              onClick={() => onEditAsset(activeAsset)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap transition-transform active:scale-95"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </button>
          )}
          {activeAsset && onCreateMaintenance && (
            <button
              type="button"
              onClick={() => onCreateMaintenance(activeAsset)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer whitespace-nowrap transition-transform active:scale-95"
            >
              <Wrench className="w-3.5 h-3.5" /> Pemeliharaan
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-300 cursor-pointer transition-transform active:scale-95"
          >
            Tutup
          </button>
        </div>
      </div>
    </AnimatedDrawer>
  );
}
