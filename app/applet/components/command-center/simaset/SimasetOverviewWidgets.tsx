'use client';

import React from 'react';
import { Building2, ShieldAlert, CheckCircle2, AlertTriangle, Layers, Wrench } from 'lucide-react';
import type { SimasetDashboardSummary, SimasetProximityAlert } from '@/domain/simaset';
import { ASSET_GROUP_META } from '@/lib/simasetCore';

interface SimasetOverviewWidgetsProps {
  summary: SimasetDashboardSummary;
  proximityAlerts?: SimasetProximityAlert[];
  onSelectAssetId?: (assetId: string) => void;
}

export function SimasetOverviewWidgets({
  summary,
  proximityAlerts = [],
  onSelectAssetId,
}: SimasetOverviewWidgetsProps) {
  const groups = ['SDA', 'BINA_MARGA', 'AMPL', 'GEDUNG_NEGARA'] as const;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">SIMASET · Inventaris &amp; Pemeliharaan Terpadu PUPR Garut</h3>
            <p className="text-xs text-slate-500">Total {summary.totalAssets} aset infrastruktur terdaftar (SDA, Bina Marga, AMPL, Gedung Negara)</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {summary.goodCount} Kondisi Baik
          </span>
          {summary.criticalCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold border border-rose-200 animate-pulse">
              <ShieldAlert className="w-3.5 h-3.5" />
              {summary.criticalCount} Kondisi Kritis
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {groups.map((groupKey) => {
          const meta = ASSET_GROUP_META[groupKey];
          const stats = summary.groupSummary[groupKey] || { total: 0, critical: 0, good: 0 };
          return (
            <div key={groupKey} className="glass-card p-4 space-y-3 border border-slate-200/80 bg-white/90">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800" style={{ color: meta.color }}>
                  {meta.shortLabel}
                </span>
                <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                  {stats.total} Aset
                </span>
              </div>
              <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">{meta.description}</p>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs font-medium text-slate-500">
                <span className="text-emerald-600 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> {stats.good} Baik
                </span>
                <span className={stats.critical > 0 ? 'text-rose-600 font-bold flex items-center gap-1' : 'text-slate-400'}>
                  <AlertTriangle className="w-3 h-3" /> {stats.critical} Kritis
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {proximityAlerts.length > 0 && (
        <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Peringatan Kedekatan Wilayah:</strong> {proximityAlerts[0].message} ({proximityAlerts[0].distanceMeters}m dari lokasi laporan)
            </span>
          </div>
          {onSelectAssetId && (
            <button
              type="button"
              onClick={() => onSelectAssetId(proximityAlerts[0].assetId)}
              className="text-[11px] font-bold text-amber-900 underline cursor-pointer shrink-0"
            >
              Lihat Aset
            </button>
          )}
        </div>
      )}
    </div>
  );
}
