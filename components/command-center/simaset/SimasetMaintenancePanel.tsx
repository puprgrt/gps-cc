'use client';

import React from 'react';
import { Wrench, CheckCircle2 } from 'lucide-react';
import type { SimasetMaintenanceRecord, SimasetAssetRecord } from '@/domain/simaset';

interface SimasetMaintenancePanelProps {
  maintenance?: SimasetMaintenanceRecord[];
  assets?: SimasetAssetRecord[];
  actorRole?: string;
  preselectedAssetId?: string | null;
  onRefresh: () => Promise<void>;
  onSelectAsset: (assetId: string) => void;
}

export function SimasetMaintenancePanel({
  maintenance = [],
  onSelectAsset,
}: SimasetMaintenancePanelProps) {
  return (
    <div className="glass-card p-6 space-y-4 bg-white/90 border border-slate-200">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-amber-600" />
          <h3 className="text-sm font-bold text-slate-900">Jadwal Pemeliharaan &amp; Perbaikan Aset PUPR</h3>
        </div>
        <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
          {maintenance.length} Agenda Aktif
        </span>
      </div>
      <p className="text-xs text-slate-500">
        Monitor kegiatan pemeliharaan berkala, perbaikan darurat, dan progres anggaran penanganan infrastruktur.
      </p>

      {maintenance.length === 0 ? (
        <div className="text-center py-10 text-slate-400 text-xs space-y-2">
          <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
          <p>Semua aset beroperasi optimal. Belum ada agenda perbaikan darurat yang tertunda.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {maintenance.map((m) => (
            <div key={m.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-800">{m.title}</p>
                <p className="text-xs text-slate-600">{m.description}</p>
              </div>
              <button
                type="button"
                onClick={() => onSelectAsset(m.assetId)}
                className="text-xs font-bold text-[#0F4C81] underline shrink-0 cursor-pointer"
              >
                Detail Aset
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
