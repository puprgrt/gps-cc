'use client';

import React from 'react';
import { Building2, ShieldAlert, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { SimasetDashboardSummary, SimasetProximityAlert } from '@/domain/simaset';
import { ASSET_GROUP_META, ASSET_GROUP_ORDER } from '@/lib/simasetCore';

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
  const byGroup = summary?.byGroup || { SDA: 0, BINA_MARGA: 0, AMPL: 0, GEDUNG_NEGARA: 0 };
  const byCondition = summary?.byCondition || {
    GOOD: 0,
    MINOR: 0,
    MODERATE: 0,
    HEAVY: 0,
    CRITICAL: 0,
    UNKNOWN: 0,
  };
  const totalAssets = summary?.totalAssets ?? 0;
  const goodCount = byCondition.GOOD ?? 0;
  const criticalCount = summary?.criticalCount ?? byCondition.CRITICAL ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--cc-text)]">
              SIMASET · Inventaris &amp; Pemeliharaan Terpadu PUPR Garut
            </h3>
            <p className="text-xs text-[var(--cc-text-muted)]">
              Total {totalAssets} aset infrastruktur terdaftar (SDA, Bina Marga, AMPL, Gedung Negara)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-semibold border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {goodCount} Kondisi Baik
          </span>
          {criticalCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 text-xs font-semibold border border-rose-500/30 animate-pulse">
              <ShieldAlert className="w-3.5 h-3.5" />
              {criticalCount} Kondisi Kritis
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ASSET_GROUP_ORDER.map((groupKey) => {
          const meta = ASSET_GROUP_META[groupKey];
          const groupTotal = byGroup[groupKey] ?? 0;
          const groupCritical = (summary?.priorityHandling || []).filter(
            (p) => p.asset_group === groupKey && p.condition === 'CRITICAL'
          ).length;
          return (
            <div
              key={groupKey}
              className="rounded-xl p-4 space-y-3 border border-[var(--cc-border)] bg-[var(--cc-surface)]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold" style={{ color: meta.color }}>
                  {meta.shortLabel}
                </span>
                <span className="text-[11px] font-semibold text-[var(--cc-text-muted)] bg-[var(--cc-surface-2)] px-2 py-0.5 rounded-md">
                  {groupTotal} Aset
                </span>
              </div>
              <p className="text-[11px] text-[var(--cc-text-muted)] line-clamp-2 leading-relaxed">
                {meta.description}
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--cc-border)] text-xs font-medium">
                <span className="text-[var(--cc-text-secondary)]">
                  Bidang {meta.defaultBidang}
                </span>
                <span
                  className={
                    groupCritical > 0
                      ? 'text-rose-400 font-bold flex items-center gap-1'
                      : 'text-[var(--cc-text-faint)] flex items-center gap-1'
                  }
                >
                  <AlertTriangle className="w-3 h-3" /> {groupCritical} Kritis
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {proximityAlerts.length > 0 && (
        <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Peringatan Kedekatan Wilayah:</strong> {proximityAlerts[0].asset_name} (
              {proximityAlerts[0].asset_code}) · {proximityAlerts[0].incident_title} (
              {proximityAlerts[0].distance_m}m dari lokasi laporan)
            </span>
          </div>
          {onSelectAssetId && (
            <button
              type="button"
              onClick={() => onSelectAssetId(proximityAlerts[0].asset_id)}
              className="text-[11px] font-bold text-amber-300 underline cursor-pointer shrink-0"
            >
              Lihat Aset
            </button>
          )}
        </div>
      )}
    </div>
  );
}
