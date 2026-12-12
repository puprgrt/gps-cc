'use client';

import React from 'react';
import { MessageSquare, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { SimasetWaReportRecord, SimasetAssetRecord } from '@/domain/simaset';

interface SimasetWaVerificationPanelProps {
  reports?: SimasetWaReportRecord[];
  assets?: SimasetAssetRecord[];
  actorRole?: string;
  onRefresh: () => Promise<void>;
  onSelectAsset: (assetId: string) => void;
}

export function SimasetWaVerificationPanel({
  reports = [],
  onSelectAsset,
}: SimasetWaVerificationPanelProps) {
  return (
    <div className="glass-card p-6 space-y-4 bg-white/90 border border-slate-200">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-900">Verifikasi Laporan Kerusakan via WhatsApp Bot</h3>
        </div>
        <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
          {reports.length} Laporan Masuk
        </span>
      </div>
      <p className="text-xs text-slate-500">
        Laporan dari warga dan petugas lapangan via WhatsApp Baileys yang otomatis disesuaikan dengan titik koordinat SIMASET.
      </p>

      {reports.length === 0 ? (
        <div className="text-center py-10 text-slate-400 text-xs space-y-2">
          <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
          <p>Belum ada laporan WhatsApp baru yang memerlukan verifikasi.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-800">{r.senderName} ({r.senderPhone})</p>
                <p className="text-xs text-slate-600">{r.textMessage}</p>
              </div>
              {r.matchedAssetId && (
                <button
                  type="button"
                  onClick={() => onSelectAsset(r.matchedAssetId!)}
                  className="text-xs font-bold text-[#0F4C81] underline shrink-0 cursor-pointer"
                >
                  Lihat Aset Tautan
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
