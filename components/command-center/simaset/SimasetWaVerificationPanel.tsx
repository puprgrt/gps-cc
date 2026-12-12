'use client';

import React, { useState } from 'react';
import { CheckCircle2, MessageSquare } from 'lucide-react';
import type { SimasetAssetRecord, SimasetWaReportRecord } from '@/domain/simaset';
import { canValidateInspections } from '@/lib/simasetCore';

interface SimasetWaVerificationPanelProps {
  reports?: SimasetWaReportRecord[];
  assets?: SimasetAssetRecord[];
  actorRole?: string;
  onRefresh: () => Promise<void>;
  onSelectAsset: (assetId: string) => void;
}

export function SimasetWaVerificationPanel({
  reports = [],
  assets = [],
  actorRole = 'viewer',
  onRefresh,
  onSelectAsset,
}: SimasetWaVerificationPanelProps) {
  const [selectedAssets, setSelectedAssets] = useState<Record<string, string>>({});
  const canVerify = canValidateInspections(actorRole);

  const handleDecision = async (report: SimasetWaReportRecord, decision: 'CONFIRMED' | 'REJECTED') => {
    const chosenAssetId =
      selectedAssets[report.id] ||
      report.matched_asset_id ||
      report.matching_candidates?.[0]?.asset_id;
    await fetch('/api/command-center/assets/wa-reports', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        report_id: report.id,
        decision,
        asset_id: chosenAssetId,
      }),
    });
    await onRefresh();
  };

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
              className="p-4 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-2)] flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0 flex-1">
                <p className="text-xs font-bold text-[var(--cc-text)]">
                  {r.sender_name} ({r.sender_phone}) ·{' '}
                  <span className="text-[11px] font-mono text-[#F4B400]">
                    {r.verification_status}
                  </span>
                </p>
                <p className="text-xs text-[var(--cc-text-secondary)]">{r.raw_text}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canVerify && r.verification_status === 'PENDING_VERIFICATION' && (
                  <>
                    <select
                      value={selectedAssets[r.id] || r.matched_asset_id || assets[0]?.id || ''}
                      onChange={(e) =>
                        setSelectedAssets((prev) => ({ ...prev, [r.id]: e.target.value }))
                      }
                      className="rounded-lg border border-[var(--cc-border)] bg-[var(--cc-surface)] px-2 py-1 text-[11px] text-[var(--cc-text)]"
                    >
                      {assets.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.asset_code} · {a.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleDecision(r, 'CONFIRMED')}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Konfirmasi
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision(r, 'REJECTED')}
                      className="rounded-lg border border-red-500/40 px-2.5 py-1 text-[11px] font-bold text-red-300 cursor-pointer"
                    >
                      Tolak
                    </button>
                  </>
                )}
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
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
