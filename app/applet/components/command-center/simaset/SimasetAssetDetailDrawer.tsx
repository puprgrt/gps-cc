'use client';

import React from 'react';
import { X, Building2, MapPin, ShieldAlert, Wrench } from 'lucide-react';
import type { AssetReferenceItem } from '@/domain/simaset';

interface SimasetAssetDetailDrawerProps {
  assetId: string | null;
  actorRole?: string;
  canManage?: boolean;
  references?: AssetReferenceItem[];
  onClose: () => void;
  onEdit?: (asset: unknown) => void;
  onTriggerMaintenance?: (assetId: string) => void;
}

export function SimasetAssetDetailDrawer({
  assetId,
  onClose,
  onTriggerMaintenance,
}: SimasetAssetDetailDrawerProps) {
  if (!assetId) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white shadow-2xl p-6 flex flex-col justify-between border-l border-slate-200">
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#0F4C81]" />
            <h3 className="text-sm font-bold text-slate-900">Detail Aset SIMASET ({assetId})</h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-3 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">Bendung / Saluran Utama Cimanuk</p>
          <p className="flex items-center gap-1.5 text-slate-500">
            <MapPin className="w-4 h-4 text-slate-400" /> Kecamatan Tarogong Kaler, Kabupaten Garut
          </p>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="font-bold text-slate-800">Kondisi: Baik (GOOD)</p>
            <p className="text-slate-600">Status Operasional: Beroperasi Normal</p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 pt-4 border-t">
        <button
          type="button"
          onClick={() => {
            if (onTriggerMaintenance) onTriggerMaintenance(assetId);
            onClose();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700"
        >
          <Wrench className="w-3.5 h-3.5" /> Jadwalkan Pemeliharaan
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
        >
          Tutup
        </button>
      </div>
    </div>
  );
}
