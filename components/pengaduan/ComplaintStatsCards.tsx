'use client';

import React from 'react';
import type { ComplaintStats } from '@/domain/models';

interface ComplaintStatsCardsProps {
  stats: ComplaintStats;
}

export function ComplaintStatsCards({ stats }: ComplaintStatsCardsProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      <StatsCard label="Total Pengaduan" value={stats.total} dot="bg-[#0F4C81]" />
      <StatsCard
        label="Kritis / Tinggi"
        value={stats.kritis + stats.tinggi}
        sub={`Kritis: ${stats.kritis}`}
        dot="bg-rose-600"
        highlight={stats.kritis > 0}
      />
      <StatsCard
        label="Menunggu & Diproses"
        value={stats.pending + stats.diproses}
        sub={`Pending: ${stats.pending}`}
        dot="bg-[#F4B400]"
      />
      <StatsCard label="Selesai Ditangani" value={stats.selesai} dot="bg-[#2E7D32]" />
    </div>
  );
}

function StatsCard({
  label,
  value,
  sub,
  dot,
  highlight = false,
}: {
  label: string;
  value: number;
  sub?: string;
  dot: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`glass-card p-3.5 flex flex-col gap-1 transition-colors ${
        highlight ? 'border-rose-300 bg-rose-50/60' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className={`w-2 h-2 rounded-full ${dot}`} />
          <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">{label}</span>
        </div>
        {sub && <span className="text-[10px] text-slate-500 font-medium">{sub}</span>}
      </div>
      <span className="text-2xl font-bold text-slate-900 font-mono">{value}</span>
    </div>
  );
}
