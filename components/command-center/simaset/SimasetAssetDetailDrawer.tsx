'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  ClipboardCheck,
  Edit3,
  FileText,
  ImagePlus,
  Loader2,
  MapPin,
  Navigation,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AssetCondition,
  AssetReferenceItem,
  SimasetAssetRecord,
  SimasetDocumentRecord,
  SimasetInspectionRecord,
} from '@/domain/simaset';
import {
  ASSET_CONDITION_META,
  ASSET_GROUP_META,
  CONDITION_ORDER,
  OPERATIONAL_STATUS_LABELS,
  normalizeAssetCondition,
  normalizeAssetGroup,
} from '@/lib/simasetCore';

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
}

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LoadedAssetDetail | null>(null);
  const [docCategory, setDocCategory] = useState('FOTO_LAPANGAN');
  const [docCaption, setDocCaption] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [showInspectForm, setShowInspectForm] = useState(false);
  const [inspCondition, setInspCondition] = useState<AssetCondition>('GOOD');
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
          };
        };
        if (json.success && json.data) {
          setDetail({
            id,
            asset: json.data.asset,
            documents: json.data.documents || [],
            inspections: json.data.inspections || [],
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
      void loadDetail(assetId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [assetId, loadDetail]);

  if (!assetId) return null;

  const scopedDetail = detail?.id === assetId ? detail : null;
  const activeAsset = scopedDetail?.asset || fallbackAsset || null;
  const documents = scopedDetail?.documents || [];
  const inspections = scopedDetail?.inspections || [];
  const loading = loadingId === assetId && !activeAsset;

  const condCode = normalizeAssetCondition(activeAsset?.condition);
  const condMeta = ASSET_CONDITION_META[condCode];
  const groupCode = normalizeAssetGroup(activeAsset?.asset_group, activeAsset?.asset_type);

  const handleUploadFile = async (file: File) => {
    if (!activeAsset) return;
    setUploadingDoc(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('doc_category', docCategory);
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

      const newDoc = json.data;
      setDetail((prev) => ({
        id: activeAsset.id,
        asset: prev?.id === activeAsset.id ? prev.asset : activeAsset,
        documents: [newDoc, ...(prev?.id === activeAsset.id ? prev.documents : [])],
        inspections: prev?.id === activeAsset.id ? prev.inspections : [],
      }));
      setDocCaption('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({ type: 'ok', text: `Berkas "${file.name}" berhasil diunggah.` });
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
            notes: inspNotes.trim() || undefined,
            auto_validate: canManage,
          }),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: SimasetInspectionRecord;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Gagal menyimpan laporan inspeksi.');
      }

      const newInsp = json.data;
      setDetail((prev) => ({
        id: activeAsset.id,
        asset: prev?.id === activeAsset.id ? prev.asset : activeAsset,
        documents: prev?.id === activeAsset.id ? prev.documents : [],
        inspections: [newInsp, ...(prev?.id === activeAsset.id ? prev.inspections : [])],
      }));
      setInspNotes('');
      setShowInspectForm(false);
      setFeedback({ type: 'ok', text: 'Hasil inspeksi kondisi aset berhasil dicatat.' });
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
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[950] flex justify-end bg-black/50 backdrop-blur-[1px]"
    >
      <div className="h-full w-full max-w-lg bg-white shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-2.5 min-w-0">
            <Building2 className="w-5 h-5 text-[#0F4C81] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-bold text-[#0F4C81]">
                {activeAsset?.asset_code || assetId}
              </p>
              <h3 className="text-sm font-bold text-slate-900 truncate">
                {activeAsset?.name || 'Memuat Detail Aset…'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs text-slate-700">
          {loading && (
            <div className="flex items-center gap-2 py-8 justify-center text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Memuat detail aset…
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {activeAsset && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                  {ASSET_GROUP_META[groupCode].shortLabel}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                  {activeAsset.asset_type_label || activeAsset.asset_type}
                </span>
                <span
                  className="rounded-md px-2 py-0.5 font-extrabold"
                  style={{ color: condMeta.color, backgroundColor: `${condMeta.color}20` }}
                >
                  {condMeta.label}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <MapPin className="w-4 h-4 text-[#0F4C81] shrink-0" />
                  Kec. {activeAsset.district || 'Garut'}
                  {activeAsset.village ? `, Desa ${activeAsset.village}` : ''}
                </p>
                {activeAsset.address && <p className="text-slate-600">{activeAsset.address}</p>}
                <p className="font-mono text-[11px] text-slate-500">
                  Geometri: {activeAsset.geometry_type} · ({activeAsset.latitude.toFixed(5)},{' '}
                  {activeAsset.longitude.toFixed(5)})
                  {activeAsset.length_m
                    ? ` · Panjang ${Math.round(activeAsset.length_m).toLocaleString('id-ID')} m`
                    : ''}
                  {activeAsset.area_m2
                    ? ` · Luas ${Math.round(activeAsset.area_m2).toLocaleString('id-ID')} m²`
                    : ''}
                </p>
                <p className="text-[11px] text-slate-600">
                  Status:{' '}
                  {OPERATIONAL_STATUS_LABELS[activeAsset.operational_status] ||
                    activeAsset.operational_status}
                </p>
              </div>

              {Object.keys(activeAsset.technical_attributes || {}).length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-800">Atribut Teknis</h4>
                  <div className="grid grid-cols-2 gap-2">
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

              {/* Foto & Dokumen Upload Section */}
              <div className="space-y-2.5 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                    <ImagePlus className="w-4 h-4 text-[#0F4C81]" />
                    Foto &amp; Dokumen Teknis ({documents.length})
                  </h4>
                </div>

                {canManage && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={docCategory}
                        onChange={(e) => setDocCategory(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-800"
                      >
                        <option value="FOTO_LAPANGAN">Foto Lapangan</option>
                        <option value="AS_BUILT_DRAWING">As-Built Drawing / PDF</option>
                        <option value="DOKUMEN_KONTRAK">Dokumen Teknis / KIB</option>
                      </select>
                      <input
                        type="text"
                        value={docCaption}
                        onChange={(e) => setDocCaption(e.target.value)}
                        placeholder="Keterangan foto/berkas…"
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] text-slate-800"
                      />
                    </div>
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
                      {uploadingDoc ? 'Mengunggah Berkas…' : 'Unggah Foto Lapangan / Dokumen PDF'}
                    </button>
                  </div>
                )}

                {documents.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    Belum ada foto atau dokumen terunggah untuk aset ini.
                  </p>
                ) : (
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
                            className="h-20 w-full rounded object-cover mb-1.5 bg-slate-100"
                          />
                        ) : (
                          <div className="h-20 w-full rounded bg-slate-100 grid place-items-center mb-1.5">
                            <FileText className="w-6 h-6 text-[#0F4C81]" />
                          </div>
                        )}
                        <p className="truncate font-semibold text-slate-800 text-[11px]">
                          {doc.caption || doc.file_name}
                        </p>
                        <p className="text-[10px] text-slate-400">{doc.doc_category}</p>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Inspeksi Lapangan Section */}
              <div className="space-y-2 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4 text-[#0F4C81]" />
                    Histori Inspeksi ({inspections.length})
                  </h4>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setShowInspectForm((v) => !v)}
                      className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
                    >
                      {showInspectForm ? 'Tutup Form' : '+ Catat Inspeksi'}
                    </button>
                  )}
                </div>

                {showInspectForm && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <select
                      value={inspCondition}
                      onChange={(e) => setInspCondition(e.target.value as AssetCondition)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      {CONDITION_ORDER.filter((c) => c !== 'UNKNOWN').map((c) => (
                        <option key={c} value={c}>
                          {ASSET_CONDITION_META[c].label}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={2}
                      value={inspNotes}
                      onChange={(e) => setInspNotes(e.target.value)}
                      placeholder="Temuan kondisi fisik di lapangan…"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={submittingInsp}
                      onClick={() => void handleSubmitInspection()}
                      className="w-full rounded-lg bg-[#0F4C81] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0B3A63] disabled:opacity-50 cursor-pointer"
                    >
                      {submittingInsp ? 'Menyimpan…' : 'Simpan Hasil Inspeksi'}
                    </button>
                  </div>
                )}

                {inspections.slice(0, 4).map((insp) => (
                  <div key={insp.id} className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">{insp.inspector_name}</span>
                      <span className="text-[10px] font-bold text-slate-500">
                        {insp.overall_condition} · {insp.validation_status}
                      </span>
                    </div>
                    {insp.notes && <p className="text-slate-600 mt-1">{insp.notes}</p>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3.5 bg-slate-50">
          {activeAsset && onFocusMap && (
            <button
              type="button"
              onClick={() => onFocusMap(activeAsset)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-3 py-2 text-xs font-bold text-white hover:bg-[#0B3A63] cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" /> Fokus Peta
            </button>
          )}
          {activeAsset && canManage && onEditAsset && (
            <button
              type="button"
              onClick={() => onEditAsset(activeAsset)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </button>
          )}
          {activeAsset && onCreateMaintenance && (
            <button
              type="button"
              onClick={() => onCreateMaintenance(activeAsset)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" /> Pemeliharaan
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-300 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
