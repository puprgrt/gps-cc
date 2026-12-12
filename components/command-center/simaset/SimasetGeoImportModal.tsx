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
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm overflow-y-auto"
    >
      <div className="my-auto w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Impor Data GeoJSON / SHP SIMASET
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
          Unggah file GeoJSON atau dataset spasial infrastruktur PUPR untuk sinkronisasi otomatis ke peta operasional.
        </p>
        <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center space-y-2">
          <Layers className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-xs text-slate-600 font-medium">
            Seret file GeoJSON ke sini atau klik untuk memilih file
          </p>
          <span className="text-[10px] text-slate-400 block">Maks. ukuran file 25 MB</span>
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
            onClick={async () => {
              await onImported(12);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3f6d] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Proses Impor
          </button>
        </div>
      </div>
    </div>
  );
}
