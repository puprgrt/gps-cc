'use client';

import React from 'react';
import { MessageSquare, CheckCircle2 } from 'lucide-react';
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
    <div className="rounded-xl p-6 space-y-4 bg-[var(--cc-surface)] border border-[var(--cc-border)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-emerald-400" />
          <h3 className="text-sm font-bold text-[var(--cc-text)]">
            Verifikasi Laporan Kerusakan via WhatsApp Bot
          </h3>
        </div>
        <span className="text-xs font-semibold text-[var(--cc-text-muted)] bg-[var(--cc-surface-2)] px-2.5 py-1 rounded-md">
          {reports.length} Laporan Masuk
        </span>
      </div>
      <p className="text-xs text-[var(--cc-text-muted)]">
        Laporan dari warga dan petugas lapangan via WhatsApp Baileys yang otomatis disesuaikan dengan titik koordinat SIMASET.
      </p>

      {reports.length === 0 ? (
        <div className="text-center py-10 text-[var(--cc-text-muted)] text-xs space-y-2">
          <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400" />
          <p>Belum ada laporan WhatsApp baru yang memerlukan verifikasi.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div
              key={r.id}
              className="p-4 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] flex items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-xs font-bold text-[var(--cc-text)]">
                  {r.sender_name} ({r.sender_phone})
                </p>
                <p className="text-xs text-[var(--cc-text-secondary)]">{r.raw_text}</p>
              </div>
              {r.matched_asset_id && (
                <button
                  type="button"
                  onClick={() => onSelectAsset(r.matched_asset_id!)}
                  className="text-xs font-bold text-[#F4B400] underline shrink-0 cursor-pointer"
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
