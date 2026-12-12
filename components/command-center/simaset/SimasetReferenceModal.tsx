'use client';

import React from 'react';
import { X, Plus } from 'lucide-react';

interface SimasetReferenceModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function SimasetReferenceModal({ open, onClose, onSaved }: SimasetReferenceModalProps) {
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kode Jenis Aset
            </label>
            <input
              type="text"
              placeholder="Contoh: SDA_BENDUNG_BARU"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Label Jenis Aset
            </label>
            <input
              type="text"
              placeholder="Contoh: Bendung Khusus / Retention Basin"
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
            onClick={async () => {
              await onSaved();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3f6d] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Referensi
          </button>
        </div>
      </div>
    </div>
  );
}
