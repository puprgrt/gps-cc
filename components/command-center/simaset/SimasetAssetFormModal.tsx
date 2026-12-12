'use client';

import React, { useState } from 'react';
import { X, Save } from 'lucide-react';
import type {
  AssetGeometryType,
  AssetReferenceItem,
  GeoJsonGeometry,
  SimasetAssetRecord,
} from '@/domain/simaset';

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

export function SimasetAssetFormModal({
  open,
  minimized = false,
  editingAsset,
  onClose,
  onSaved,
}: SimasetAssetFormModalProps) {
  const [name, setName] = useState(editingAsset?.name || '');
  const [district, setDistrict] = useState(editingAsset?.district || 'Tarogong Kaler');

  if (!open || minimized) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm overflow-y-auto"
    >
      <div className="my-auto w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            {editingAsset ? 'Edit Aset SIMASET' : 'Registrasi Aset Baru'}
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
        <p className="text-xs text-slate-500">
          Form registrasi dan pemutakhiran data spasial &amp; teknis infrastruktur PUPR Garut.
        </p>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Aset</label>
            <input
              type="text"
              value={name || editingAsset?.name || ''}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Bendung Cimanuk Hulu"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kecamatan</label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onSaved({
                asset_code:
                  editingAsset?.asset_code ||
                  `PUPR-GRT-AST-${Math.floor(Math.random() * 900 + 100)}`,
                name: name.trim() || editingAsset?.name || 'Aset Baru',
                latitude: editingAsset?.latitude ?? -7.227,
                longitude: editingAsset?.longitude ?? 107.915,
              });
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3f6d] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Simpan Aset
          </button>
        </div>
      </div>
    </div>
  );
}
