'use client';

import React from 'react';
import { X, Upload, Layers } from 'lucide-react';
import type { AssetReferenceItem } from '@/domain/simaset';

interface SimasetGeoImportModalProps {
  open: boolean;
  references?: AssetReferenceItem[];
  onClose: () => void;
  onImported: (count: number) => Promise<void>;
}

export function SimasetGeoImportModal({ open, onClose, onImported }: SimasetGeoImportModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="text-sm font-bold text-slate-900">Impor Data GeoJSON / SHP SIMASET</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-slate-500">
          Unggah file GeoJSON atau dataset spasial infrastruktur PUPR untuk sinkronisasi otomatis ke peta operasional.
        </p>
        <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center space-y-2">
          <Layers className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-xs text-slate-600 font-medium">Seret file GeoJSON ke sini atau klik untuk memilih file</p>
          <span className="text-[10px] text-slate-400 block">Maks. ukuran file 25 MB</span>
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
            onClick={async () => {
              await onImported(12);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3f6d]"
          >
            <Upload className="w-3.5 h-3.5" /> Proses Impor
          </button>
        </div>
      </div>
    </div>
  );
}
