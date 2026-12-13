'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Loader2, MapPin, PencilRuler, Save, X } from 'lucide-react';
import {
  ENTRANCE_VARIANTS,
  TRANSITION_PRESETS,
  getMinimalVariants,
  resolveTransition,
} from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import type {
  AssetCondition,
  AssetGeometryType,
  AssetOperationalStatus,
  AssetReferenceItem,
  GeoJsonGeometry,
  SimasetAssetRecord,
} from '@/domain/simaset';
import {
  ASSET_CONDITION_META,
  ASSET_GROUP_META,
  CONDITION_ORDER,
  DEFAULT_ASSET_REFERENCES,
  OPERATIONAL_STATUS_LABELS,
} from '@/lib/simasetCore';
import { computeGeometryCentroid, computeGeometryMetrics } from '@/lib/simasetGeo';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';

interface SimasetAssetFormModalProps {
  open: boolean;
  minimized?: boolean;
  editingAsset?: SimasetAssetRecord | null;
  references?: AssetReferenceItem[];
  drawnGeoJson?: GeoJsonGeometry | null;
  onStartMapDraw?: (mode: AssetGeometryType, currentGeo?: GeoJsonGeometry | null) => void;
  onClose: () => void;
  onSaved: (saved: {
    asset_code: string;
    name: string;
    latitude: number;
    longitude: number;
  }) => void;
}

function SimasetAssetFormInner({
  minimized,
  editingAsset,
  references,
  drawnGeoJson,
  onStartMapDraw,
  onClose,
  onSaved,
}: Omit<SimasetAssetFormModalProps, 'open'>) {
  const { isMinimal } = useMotionPreferences();
  const refPool = references && references.length > 0 ? references : DEFAULT_ASSET_REFERENCES;

  const [name, setName] = useState(editingAsset?.name || '');
  const [assetType, setAssetType] = useState(
    editingAsset?.asset_type || refPool[0]?.asset_type_code || 'SDA_BENDUNG'
  );
  const [district, setDistrict] = useState(editingAsset?.district || 'Tarogong Kaler');
  const [village, setVillage] = useState(editingAsset?.village || '');
  const [address, setAddress] = useState(editingAsset?.address || '');
  const [condition, setCondition] = useState<AssetCondition>(editingAsset?.condition || 'GOOD');
  const [operationalStatus, setOperationalStatus] = useState<AssetOperationalStatus>(
    editingAsset?.operational_status || 'OPERATIONAL'
  );
  const [builtYear, setBuiltYear] = useState(
    editingAsset?.built_year ? String(editingAsset.built_year) : ''
  );
  const [description, setDescription] = useState(editingAsset?.description || '');
  const [manualLat, setManualLat] = useState<string | null>(null);
  const [manualLng, setManualLng] = useState<string | null>(null);
  const [techAttrs, setTechAttrs] = useState<Record<string, unknown>>(
    editingAsset?.technical_attributes || {}
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeGeo = drawnGeoJson || editingAsset?.geojson || null;
  const drawnCentroid = useMemo(
    () => (drawnGeoJson ? computeGeometryCentroid(drawnGeoJson) : null),
    [drawnGeoJson]
  );

  const latitude =
    manualLat ??
    (drawnCentroid ? String(drawnCentroid.latitude) : String(editingAsset?.latitude ?? -7.214));
  const longitude =
    manualLng ??
    (drawnCentroid ? String(drawnCentroid.longitude) : String(editingAsset?.longitude ?? 107.906));

  const selectedRef = useMemo(
    () => refPool.find((r) => r.asset_type_code === assetType) || refPool[0],
    [refPool, assetType]
  );

  const activeMetrics = useMemo(
    () => (activeGeo ? computeGeometryMetrics(activeGeo) : null),
    [activeGeo]
  );

  useEffect(() => {
    if (minimized) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [minimized, saving, onClose]);

  const panelVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.scaleFade)
    : ENTRANCE_VARIANTS.scaleFade;
  const errorVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.fadeUp)
    : ENTRANCE_VARIANTS.fadeUp;

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Nama aset wajib diisi.');
      return;
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!activeGeo && (!Number.isFinite(latNum) || !Number.isFinite(lngNum))) {
      setError('Koordinat latitude dan longitude wajib valid.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...(editingAsset?.id ? { id: editingAsset.id, asset_code: editingAsset.asset_code } : {}),
        name: name.trim(),
        asset_type: selectedRef?.asset_type_code || assetType,
        asset_group: selectedRef?.asset_group,
        subgroup: selectedRef?.subgroup,
        bidang: selectedRef?.default_bidang,
        district: district.trim() || null,
        village: village.trim() || null,
        address: address.trim() || null,
        description: description.trim() || null,
        condition,
        operational_status: operationalStatus,
        built_year: builtYear ? Number(builtYear) : 0,
        latitude: Number.isFinite(latNum) ? latNum : -7.214,
        longitude: Number.isFinite(lngNum) ? lngNum : 107.906,
        geojson: activeGeo || { type: 'Point', coordinates: [lngNum, latNum] },
        technical_attributes: techAttrs,
        source: 'SIMASET_WEBGIS',
      };

      const res = await fetch('/api/command-center/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        data?: SimasetAssetRecord;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Gagal menyimpan data aset.');
      }

      onSaved({
        asset_code: json.data.asset_code,
        name: json.data.name,
        latitude: json.data.latitude,
        longitude: json.data.longitude,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data aset.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      role="dialog"
      aria-modal={!minimized}
      aria-hidden={Boolean(minimized)}
      initial={{ opacity: 0 }}
      animate={{ opacity: minimized ? 0 : 1 }}
      exit={{ opacity: 0 }}
      transition={resolveTransition(TRANSITION_PRESETS.modal, isMinimal)}
      onClick={(e) => {
        if (!minimized && !saving && e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm overflow-y-auto ${
        minimized ? 'pointer-events-none select-none' : ''
      }`}
    >
      <motion.div
        variants={panelVariants}
        initial="hidden"
        animate={minimized ? 'exit' : 'visible'}
        exit="exit"
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              {editingAsset ? `Edit Aset (${editingAsset.asset_code})` : 'Registrasi Aset SIMASET Baru'}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Input profil infrastruktur, atribut teknis bidang, dan koordinat / geometri spasial WebGIS.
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Aset / Ruas / Bangunan *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Bendung Cimanuk Hulu / Ruas Jalan Samarang"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Klasifikasi Jenis Aset
            </label>
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              {refPool.map((r) => (
                <option key={r.asset_type_code} value={r.asset_type_code}>
                  [{ASSET_GROUP_META[r.asset_group].shortLabel}] {r.asset_type_label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kondisi Fisik</label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as AssetCondition)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              {CONDITION_ORDER.map((c) => (
                <option key={c} value={c}>
                  {ASSET_CONDITION_META[c].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kecamatan</label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              {UPT_KECAMATAN_LIST.map((u) => (
                <option key={u.uptId} value={u.kecamatan}>
                  {u.kecamatan}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Desa / Kelurahan</label>
            <input
              type="text"
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              placeholder="Contoh: Cimawate"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Status Operasional
            </label>
            <select
              value={operationalStatus}
              onChange={(e) => setOperationalStatus(e.target.value as AssetOperationalStatus)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              {Object.entries(OPERATIONAL_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Bangun</label>
            <input
              type="number"
              value={builtYear}
              onChange={(e) => setBuiltYear(e.target.value)}
              placeholder="Contoh: 2021"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat / Lokasi</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Lokasi detail ruas jalan, sungai, atau gedung"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
        </div>

        {/* Spatial Geometry & Draw Controls */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <MapPin className="w-4 h-4 text-[#0F4C81]" />
              <span>
                Geometri Spasial:{' '}
                <span className="font-mono text-[#0F4C81]">{activeGeo?.type || 'Point'}</span>
                {activeMetrics && activeMetrics.length_m > 0
                  ? ` · ${activeMetrics.length_m.toLocaleString('id-ID')} m`
                  : ''}
                {activeMetrics && activeMetrics.area_m2 > 0
                  ? ` · ${activeMetrics.area_m2.toLocaleString('id-ID')} m²`
                  : ''}
              </span>
            </div>
            {onStartMapDraw && (
              <div className="flex flex-wrap gap-1.5">
                {(selectedRef?.allowed_geometries || ['Point', 'LineString', 'Polygon']).map(
                  (geoMode) => (
                    <button
                      key={geoMode}
                      type="button"
                      onClick={() => onStartMapDraw(geoMode, activeGeo)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#0F4C81] hover:text-[#0F4C81] cursor-pointer"
                    >
                      <PencilRuler className="w-3 h-3" /> Gambar {geoMode}
                    </button>
                  )
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Latitude (Centroid)
              </label>
              <input
                type="number"
                step="0.000001"
                value={latitude}
                onChange={(e) => setManualLat(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Longitude (Centroid)
              </label>
              <input
                type="number"
                step="0.000001"
                value={longitude}
                onChange={(e) => setManualLng(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Dynamic Technical Attributes */}
        {selectedRef?.technical_schema && selectedRef.technical_schema.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-800">
              Atribut Teknis ({selectedRef.asset_type_label})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {selectedRef.technical_schema.map((field) => (
                <div key={field.key}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {field.label} {field.unit ? `(${field.unit})` : ''}
                  </label>
                  {field.fieldType === 'select' && field.options ? (
                    <select
                      value={String(techAttrs[field.key] || '')}
                      onChange={(e) =>
                        setTechAttrs((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="">Pilih…</option>
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field.fieldType === 'number' ? 'number' : 'text'}
                      value={String(techAttrs[field.key] ?? '')}
                      placeholder={field.placeholder || ''}
                      onChange={(e) =>
                        setTechAttrs((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Catatan / Keterangan
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Catatan kondisi eksisting atau histori penanganan"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
          />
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
            disabled={saving}
            className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer transition-transform active:scale-95"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3f6d] disabled:opacity-50 cursor-pointer transition-transform active:scale-95"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {saving ? 'Menyimpan…' : 'Simpan Aset'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function SimasetAssetFormModal(props: SimasetAssetFormModalProps) {
  return (
    <AnimatePresence>
      {props.open && (
        <SimasetAssetFormInner
          key={props.editingAsset?.id || 'create'}
          minimized={props.minimized}
          editingAsset={props.editingAsset}
          references={props.references}
          drawnGeoJson={props.drawnGeoJson}
          onStartMapDraw={props.onStartMapDraw}
          onClose={props.onClose}
          onSaved={props.onSaved}
        />
      )}
    </AnimatePresence>
  );
}
