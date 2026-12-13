'use client';

import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ENTRANCE_VARIANTS, getMinimalVariants } from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { AnimatedDialog } from '@/components/ui/animated-dialog';
import {
  AlertCircle,
  CheckCircle2,
  FileCode2,
  Layers,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AssetCondition, AssetReferenceItem, GeoJsonGeometry } from '@/domain/simaset';
import { ASSET_CONDITION_META, CONDITION_ORDER } from '@/lib/simasetCore';
import { parseKmlToGeoJsonFeatures } from '@/lib/simasetGeo';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';

interface SimasetGeoImportModalProps {
  open: boolean;
  references?: AssetReferenceItem[];
  onClose: () => void;
  onImported: (count: number) => Promise<void>;
}

interface ParsedFeaturePreview {
  name?: string;
  geometry: GeoJsonGeometry;
  properties: Record<string, unknown>;
}

function extractGeoJsonFeatures(raw: unknown): ParsedFeaturePreview[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as Record<string, unknown>;

  if (obj.type === 'FeatureCollection' && Array.isArray(obj.features)) {
    const out: ParsedFeaturePreview[] = [];
    for (const item of obj.features) {
      if (!item || typeof item !== 'object') continue;
      const feat = item as Record<string, unknown>;
      if (!feat.geometry || typeof feat.geometry !== 'object') continue;
      const props =
        feat.properties && typeof feat.properties === 'object'
          ? (feat.properties as Record<string, unknown>)
          : {};
      out.push({
        name: String(props.name || props.nama || props.NAMA || props.NAMOBJ || '').trim() || undefined,
        geometry: feat.geometry as GeoJsonGeometry,
        properties: props,
      });
    }
    return out;
  }

  if (obj.type === 'Feature' && obj.geometry && typeof obj.geometry === 'object') {
    const props =
      obj.properties && typeof obj.properties === 'object'
        ? (obj.properties as Record<string, unknown>)
        : {};
    return [
      {
        name: String(props.name || props.nama || '').trim() || undefined,
        geometry: obj.geometry as GeoJsonGeometry,
        properties: props,
      },
    ];
  }

  if (typeof obj.type === 'string' && obj.coordinates !== undefined) {
    return [{ geometry: obj as unknown as GeoJsonGeometry, properties: {} }];
  }

  if (Array.isArray(raw)) {
    return raw.flatMap((entry) => extractGeoJsonFeatures(entry));
  }

  return [];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SimasetGeoImportModal({
  open,
  references = [],
  onClose,
  onImported,
}: SimasetGeoImportModalProps) {
  const { isMinimal } = useMotionPreferences();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedFeatures, setParsedFeatures] = useState<ParsedFeaturePreview[]>([]);
  const [parseMode, setParseMode] = useState<'parsed' | 'server_file' | null>(null);
  const [defaultAssetType, setDefaultAssetType] = useState<string>('');
  const [defaultDistrict, setDefaultDistrict] = useState<string>('');
  const [defaultCondition, setDefaultCondition] = useState<AssetCondition>('GOOD');
  const [isDragging, setIsDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const geometrySummary = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of parsedFeatures) {
      const t = String(f.geometry?.type || 'Unknown');
      counts[t] = (counts[t] || 0) + 1;
    }
    return Object.entries(counts)
      .map(([k, v]) => `${v} ${k}`)
      .join(' · ');
  }, [parsedFeatures]);

  const errorVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.fadeUp)
    : ENTRANCE_VARIANTS.fadeUp;

  const resetFile = () => {
    setSelectedFile(null);
    setParsedFeatures([]);
    setParseMode(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFile = async (file: File) => {
    setError(null);
    if (file.size > 25 * 1024 * 1024) {
      setError('Ukuran file melebihi batas maksimal 25 MB.');
      return;
    }

    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith('.geojson') &&
      !lower.endsWith('.json') &&
      !lower.endsWith('.kml') &&
      !lower.endsWith('.zip')
    ) {
      setError('Format tidak didukung. Pilih file .geojson, .json, .kml, atau Shapefile (.zip).');
      return;
    }

    setSelectedFile(file);
    setParsing(true);
    try {
      if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
        const text = await file.text();
        const json = JSON.parse(text) as unknown;
        const feats = extractGeoJsonFeatures(json);
        if (feats.length === 0) {
          throw new Error('File GeoJSON tidak mengandung fitur geometri yang valid.');
        }
        setParsedFeatures(feats);
        setParseMode('parsed');
      } else if (lower.endsWith('.kml')) {
        const text = await file.text();
        const feats = parseKmlToGeoJsonFeatures(text).map((f) => ({
          name: f.name,
          geometry: f.geometry,
          properties: { name: f.name },
        }));
        if (feats.length === 0) {
          throw new Error('Tidak ditemukan Placemark geometri di dalam file KML.');
        }
        setParsedFeatures(feats);
        setParseMode('parsed');
      } else if (lower.endsWith('.zip')) {
        try {
          const buf = await file.arrayBuffer();
          const shpModule = (await import('shpjs')) as unknown as {
            default: (data: ArrayBuffer) => Promise<unknown>;
          };
          const parsedShp = await shpModule.default(buf);
          const feats = extractGeoJsonFeatures(parsedShp);
          if (feats.length > 0) {
            setParsedFeatures(feats);
            setParseMode('parsed');
          } else {
            setParsedFeatures([]);
            setParseMode('server_file');
          }
        } catch {
          // Fallback: upload zip directly to server API
          setParsedFeatures([]);
          setParseMode('server_file');
        }
      }
    } catch (err) {
      setParsedFeatures([]);
      setParseMode(null);
      setError(err instanceof Error ? err.message : 'Gagal membaca file spasial.');
    } finally {
      setParsing(false);
    }
  };

  const handleSubmitImport = async () => {
    if (!selectedFile) {
      setError('Silakan pilih file GeoJSON, KML, atau Shapefile (.zip) terlebih dahulu.');
      return;
    }

    setUploading(true);
    setError(null);
    try {
      let response: Response;
      if (parseMode === 'parsed' && parsedFeatures.length > 0) {
        response = await fetch('/api/command-center/assets/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            features: parsedFeatures,
            asset_type: defaultAssetType || undefined,
            district: defaultDistrict || undefined,
            condition: defaultCondition,
            source: `IMPORT_${selectedFile.name.split('.').pop()?.toUpperCase() || 'GEO'}`,
          }),
        });
      } else {
        const formData = new FormData();
        formData.append('file', selectedFile);
        if (defaultAssetType) formData.append('asset_type', defaultAssetType);
        if (defaultDistrict) formData.append('district', defaultDistrict);
        formData.append('condition', defaultCondition);
        response = await fetch('/api/command-center/assets/import', {
          method: 'POST',
          body: formData,
        });
      }

      const json = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        importedCount?: number;
        error?: string;
      };

      if (!response.ok || !json.success) {
        throw new Error(json.error || 'Gagal mengimpor fitur spasial ke database.');
      }

      const count = json.importedCount ?? parsedFeatures.length;
      resetFile();
      await onImported(count);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses unggahan file.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <AnimatedDialog
      open={open}
      onClose={uploading ? undefined : onClose}
      closeOnBackdrop={!uploading}
      closeOnEscape={!uploading}
      ariaLabel="Impor Data GeoJSON KML SHP SIMASET"
      panelClassName="my-auto w-full max-w-xl"
    >
      <div className="w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Impor Data GeoJSON / KML / SHP SIMASET
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Unggah dataset spasial infrastruktur PUPR untuk disimpan &amp; ditampilkan ke WebGIS.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".geojson,.json,.kml,.zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />

        {!selectedFile ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFile(file);
            }}
            className={`w-full border-2 border-dashed rounded-xl p-6 text-center space-y-2 transition cursor-pointer ${
              isDragging
                ? 'border-[#0F4C81] bg-sky-50'
                : 'border-slate-300 hover:border-[#0F4C81] hover:bg-slate-50'
            }`}
          >
            <Layers className="w-8 h-8 text-[#0F4C81] mx-auto" />
            <p className="text-xs text-slate-700 font-semibold">
              Klik untuk memilih file atau seret ke sini
            </p>
            <span className="text-[11px] text-slate-500 block">
              Mendukung GeoJSON (.geojson / .json), KML (.kml), dan Shapefile terkompresi (.zip) · Maks 25 MB
            </span>
          </button>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileCode2 className="w-5 h-5 text-[#0F4C81] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{selectedFile.name}</p>
                  <p className="text-[11px] text-slate-500">{formatBytes(selectedFile.size)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetFile}
                disabled={uploading}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Ganti File
              </button>
            </div>

            {parsing ? (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin text-[#0F4C81]" />
                <span>Membaca fitur geometri…</span>
              </div>
            ) : parsedFeatures.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {parsedFeatures.length} fitur siap diimpor ({geometrySummary})
                  </span>
                </div>
                <div className="max-h-24 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 text-[11px] text-slate-600 space-y-1">
                  {parsedFeatures.slice(0, 5).map((f, idx) => (
                    <div key={`${f.name || 'feat'}-${idx}`} className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-800">
                        {f.name || `Fitur #${idx + 1}`}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-500">
                        {f.geometry.type}
                      </span>
                    </div>
                  ))}
                  {parsedFeatures.length > 5 && (
                    <p className="text-[10px] text-slate-400">
                      +{parsedFeatures.length - 5} fitur lainnya…
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-600">
                File Shapefile (.zip) siap diproses langsung oleh server saat Anda menekan Proses Impor.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Jenis Aset Default
            </label>
            <select
              value={defaultAssetType}
              onChange={(e) => setDefaultAssetType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              <option value="">Otomatis dari File / Geometri</option>
              {references.map((r) => (
                <option key={r.asset_type_code} value={r.asset_type_code}>
                  {r.asset_type_label} ({r.asset_group})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Kecamatan Default
            </label>
            <select
              value={defaultDistrict}
              onChange={(e) => setDefaultDistrict(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              <option value="">Sesuai Atribut File</option>
              {UPT_KECAMATAN_LIST.map((u) => (
                <option key={u.uptId} value={u.kecamatan}>
                  {u.kecamatan}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Kondisi Awal
            </label>
            <select
              value={defaultCondition}
              onChange={(e) => setDefaultCondition(e.target.value as AssetCondition)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              {CONDITION_ORDER.map((c) => (
                <option key={c} value={c}>
                  {ASSET_CONDITION_META[c].shortLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div
              key={error}
              variants={errorVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer transition-transform active:scale-95"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!selectedFile || parsing || uploading || (parseMode === null && !error)}
            onClick={() => void handleSubmitImport()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3f6d] disabled:opacity-50 cursor-pointer transition-transform active:scale-95"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {uploading ? 'Mengunggah & Menyimpan…' : 'Proses Impor'}
          </button>
        </div>
      </div>
    </AnimatedDialog>
  );
}
