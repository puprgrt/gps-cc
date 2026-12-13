'use client';

import React from 'react';
import { motion } from 'motion/react';
import { Building2, CheckCircle2, ShieldAlert, Loader2 } from 'lucide-react';
import type { SimasetDashboardSummary } from '@/domain/simaset';
import { ASSET_GROUP_META, ASSET_GROUP_ORDER } from '@/lib/simasetCore';
import { AnimatedNumber, StaggerGroup, StaggerItem, useMotionPreferences } from '@/components/motion';
import { TRANSITION_PRESETS } from '@/lib/motion';

interface PimpinanSimasetPanelProps {
  summary: SimasetDashboardSummary;
  loading?: boolean;
}

export function PimpinanSimasetPanel({ summary, loading = false }: PimpinanSimasetPanelProps) {
  const { isMinimal } = useMotionPreferences();
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 gap-3 bg-white/80 rounded-2xl border border-slate-200">
        <Loader2 className="w-6 h-6 animate-spin text-[#0F4C81]" />
        <p className="text-xs text-slate-500 font-medium">Memuat ringkasan eksekutif SIMASET...</p>
      </div>
    );
  }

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
  const priorityHandling = summary?.priorityHandling ?? [];

  return (
    <div className="space-y-5">
      <div className="glass-card p-6 bg-white/90 border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-sky-500/10 text-[#0F4C81]">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Ringkasan Eksekutif Aset &amp; Infrastruktur (SIMASET)
              </h3>
              <p className="text-xs text-slate-500">
                Total {totalAssets} aset terdaftar di Dinas PUPR Kabupaten Garut
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
              <CheckCircle2 className="w-4 h-4" />
              <AnimatedNumber value={goodCount} /> Kondisi Baik
            </span>
            {criticalCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 text-xs font-bold border border-rose-300 shadow-xs">
                <ShieldAlert className="w-4 h-4" />
                <AnimatedNumber value={criticalCount} /> Kondisi Kritis
              </span>
            )}
          </div>
        </div>

        <StaggerGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-2">
          {ASSET_GROUP_ORDER.map((groupKey) => {
            const meta = ASSET_GROUP_META[groupKey];
            const groupTotal = byGroup[groupKey] ?? 0;
            const groupCritical = priorityHandling.filter(
              (p) => p.asset_group === groupKey && p.condition === 'CRITICAL'
            ).length;
            return (
              <StaggerItem key={groupKey}>
                <motion.div
                  whileHover={isMinimal ? undefined : { y: -2, borderRadius: 16 }}
                  transition={TRANSITION_PRESETS.hover}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/80 space-y-3 h-full transition-shadow hover:shadow-md hover:border-slate-300"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: meta.color }}>
                      {meta.label}
                    </span>
                    <span className="text-xs font-extrabold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200 tabular-nums">
                      <AnimatedNumber value={groupTotal} />
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 line-clamp-2">{meta.description}</p>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 text-xs">
                    <span className="text-slate-600 font-semibold">Bidang {meta.defaultBidang}</span>
                    <span
                      className={
                        groupCritical > 0
                          ? 'text-rose-700 font-bold flex items-center gap-1'
                          : 'text-slate-400 flex items-center gap-1'
                      }
                    >
                      <ShieldAlert className="w-3.5 h-3.5" /> {groupCritical} Kritis
                    </span>
                  </div>
                </motion.div>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </div>

      {priorityHandling.length > 0 && (
        <div className="glass-card p-6 bg-white/90 border border-slate-200 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Prioritas Penanganan &amp; Arahan Pimpinan
            </h3>
          </div>
          <div className="space-y-3">
            {priorityHandling.map((item) => (
              <div
                key={item.asset_id}
                className="p-4 rounded-xl border border-rose-200 bg-rose-50/60 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-rose-800">
                      {item.asset_code}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{item.name}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                      {item.condition}
                    </span>
                  </div>
                  <p className="text-xs text-rose-900/90 font-medium">Rekomendasi: {item.reason}</p>
                </div>
                <span className="text-xs font-bold text-slate-600 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
                  Kec. {item.district}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
