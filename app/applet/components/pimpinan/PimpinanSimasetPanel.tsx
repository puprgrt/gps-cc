'use client';

import React from 'react';
import { Building2, CheckCircle2, ShieldAlert, Loader2, Wrench } from 'lucide-react';
import type { SimasetDashboardSummary } from '@/domain/simaset';
import { ASSET_GROUP_META } from '@/lib/simasetCore';

interface PimpinanSimasetPanelProps {
  summary: SimasetDashboardSummary;
  loading?: boolean;
}

export function PimpinanSimasetPanel({ summary, loading = false }: PimpinanSimasetPanelProps) {
  const groups = ['SDA', 'BINA_MARGA', 'AMPL', 'GEDUNG_NEGARA'] as const;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 gap-3 bg-white/80 rounded-2xl border border-slate-200">
        <Loader2 className="w-6 h-6 animate-spin text-[#0F4C81]" />
        <p className="text-xs text-slate-500 font-medium">Memuat ringkasan eksekutif SIMASET...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="glass-card p-6 bg-white/90 border border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-sky-500/10 text-[#0F4C81]">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Ringkasan Eksekutif Aset &amp; Infrastruktur (SIMASET)</h3>
              <p className="text-xs text-slate-500">Total {summary.totalAssets} aset terdaftar di Dinas PUPR Kabupaten Garut</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
              <CheckCircle2 className="w-4 h-4" />
              {summary.goodCount} Kondisi Baik
            </span>
            {summary.criticalCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 text-xs font-bold border border-rose-200 animate-pulse">
                <ShieldAlert className="w-4 h-4" />
                {summary.criticalCount} Kondisi Kritis
              </span>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-2">
          {groups.map((groupKey) => {
            const meta = ASSET_GROUP_META[groupKey];
            const stats = summary.groupSummary[groupKey] || { total: 0, critical: 0, good: 0 };
            return (
              <div key={groupKey} className="p-4 rounded-xl border border-slate-200 bg-slate-50/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold" style={{ color: meta.color }}>
                    {meta.label}
                  </span>
                  <span className="text-xs font-extrabold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {stats.total}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 line-clamp-2">{meta.description}</p>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 text-xs">
                  <span className="text-emerald-700 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {stats.good} Baik
                  </span>
                  <span className={stats.critical > 0 ? 'text-rose-700 font-bold flex items-center gap-1' : 'text-slate-400'}>
                    <ShieldAlert className="w-3.5 h-3.5" /> {stats.critical} Kritis
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {summary.priorityHandling.length > 0 && (
        <div className="glass-card p-6 bg-white/90 border border-slate-200 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-600" />
            <h3 className="text-sm font-bold text-slate-900">Prioritas Penanganan &amp; Arahan Pimpinan</h3>
          </div>
          <div className="space-y-3">
            {summary.priorityHandling.map((item) => (
              <div key={item.assetId} className="p-4 rounded-xl border border-rose-200 bg-rose-50/60 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-rose-800">{item.assetId}</span>
                    <span className="text-xs font-bold text-slate-900">{item.assetName}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                      {item.condition}
                    </span>
                  </div>
                  <p className="text-xs text-rose-900/90 font-medium">Rekomendasi: {item.recommendation}</p>
                </div>
                <span className="text-xs font-bold text-slate-600 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
                  Bidang {item.bidang}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
