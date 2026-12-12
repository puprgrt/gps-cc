'use client';

import React from 'react';
import { X, Save, MapPin } from 'lucide-react';
import type { SimasetAssetRecord, AssetReferenceItem, GeoJsonGeometry } from '@/domain/simaset';

interface SimasetAssetFormModalProps {
  open: boolean;
  minimized?: boolean;
  editingAsset?: SimasetAssetRecord | null;
  references?: AssetReferenceItem[];
  drawnGeoJson?: GeoJsonGeometry | null;
  onStartMapDraw?: (mode: string) => void;
  onClose: () => void;
  onSaved: (saved: { asset_code: string; name: string; latitude: number; longitude: number }) => void;
}

export function SimasetAssetFormModal({
  open,
  minimized = false,
  editingAsset,
  onClose,
  onSaved,
}: SimasetAssetFormModalProps) {
  if (!open || minimized) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            {editingAsset ? 'Edit Aset SIMASET' : 'Registrasi Aset Baru'}
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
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
              defaultValue={editingAsset?.name || ''}
              placeholder="Contoh: Bendung Cimanuk Hulu"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kecamatan</label>
            <input
              type="text"
              defaultValue={editingAsset?.kecamatan || 'Tarogong Kaler'}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-3 border-t">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onSaved({
                asset_code: editingAsset?.code || 'AST-' + Math.floor(Math.random() * 900 + 100),
                name: editingAsset?.name || 'Aset Baru',
                latitude: editingAsset?.lat || -7.227,
                longitude: editingAsset?.lng || 107.915,
              });
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3f6d]"
          >
            <Save className="w-3.5 h-3.5" /> Simpan Aset
          </button>
        </div>
      </div>
    </div>
  );
}
