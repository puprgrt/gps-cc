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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="text-sm font-bold text-slate-900">Tambah Klasifikasi Referensi Aset</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Jenis Aset</label>
            <input
              type="text"
              placeholder="Contoh: SDA_BENDUNG_BARU"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Label Jenis Aset</label>
            <input
              type="text"
              placeholder="Contoh: Bendung Khusus / Retention Basin"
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
            onClick={async () => {
              await onSaved();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3f6d]"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Referensi
          </button>
        </div>
      </div>
    </div>
  );
}
