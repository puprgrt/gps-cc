'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Loader2, Plus, X } from 'lucide-react';
import type { AssetGeometryType, AssetGroup } from '@/domain/simaset';
import { ASSET_GROUP_META, ASSET_GROUP_ORDER } from '@/lib/simasetCore';
import { ENTRANCE_VARIANTS, getMinimalVariants } from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { AnimatedDialog } from '@/components/ui/animated-dialog';

interface SimasetReferenceModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function SimasetReferenceModal({ open, onClose, onSaved }: SimasetReferenceModalProps) {
  const { isMinimal } = useMotionPreferences();
  const [assetGroup, setAssetGroup] = useState<AssetGroup>('SDA');
  const [subgroup, setSubgroup] = useState('');
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [geometry, setGeometry] = useState<AssetGeometryType>('Point');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errorVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.fadeUp)
    : ENTRANCE_VARIANTS.fadeUp;

  const handleSubmit = async () => {
    if (!code.trim() || !label.trim()) {
      setError('Kode dan label jenis aset wajib diisi.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/command-center/assets/references', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          asset_group: assetGroup,
          subgroup: subgroup.trim() || 'Klasifikasi Tambahan',
          asset_type_code: code.trim().toUpperCase(),
          asset_type_label: label.trim(),
          default_bidang: ASSET_GROUP_META[assetGroup].defaultBidang,
          allowed_geometries: [geometry],
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menyimpan referensi.');
      }
      setCode('');
      setLabel('');
      setSubgroup('');
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan referensi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatedDialog
      open={open}
      onClose={saving ? undefined : onClose}
      closeOnBackdrop={!saving}
      closeOnEscape={!saving}
      ariaLabel="Tambah Klasifikasi Referensi Aset"
      panelClassName="my-auto w-full max-w-md"
    >
      <div className="w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Tambah Klasifikasi Referensi Aset
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kelompok Utama</label>
            <select
              value={assetGroup}
              onChange={(e) => setAssetGroup(e.target.value as AssetGroup)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              {ASSET_GROUP_ORDER.map((g) => (
                <option key={g} value={g}>
                  {ASSET_GROUP_META[g].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Sub-Kelompok</label>
            <input
              type="text"
              value={subgroup}
              onChange={(e) => setSubgroup(e.target.value)}
              placeholder="Contoh: Tampungan & Retensi Banjir"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Jenis Aset *</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Contoh: SDA_KOLAM_RETENSI"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Label Jenis Aset *</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Contoh: Kolam Retensi Banjir"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Geometri Utama</label>
            <select
              value={geometry}
              onChange={(e) => setGeometry(e.target.value as AssetGeometryType)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              <option value="Point">Point (Titik)</option>
              <option value="LineString">LineString (Garis/Ruas)</option>
              <option value="Polygon">Polygon (Area)</option>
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
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700"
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
            onClick={() => void handleSubmit()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3f6d] disabled:opacity-50 cursor-pointer transition-transform active:scale-95"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Tambah Referensi
          </button>
        </div>
      </div>
    </AnimatedDialog>
  );
}
