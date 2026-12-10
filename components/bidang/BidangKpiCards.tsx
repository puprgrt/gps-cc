'use client';

import React from 'react';
import type { BidangKpiSummary } from '@/domain/models';

interface BidangKpiCardsProps {
  kpi: BidangKpiSummary;
}

export function BidangKpiCards({ kpi }: BidangKpiCardsProps) {
  const items = [
    { label: 'Total Tiket', value: kpi.totalTiket, dot: 'bg-[#0F4C81]', highlight: false },
    { label: 'Menunggu', value: kpi.pending, dot: 'bg-[#F4B400]', highlight: false },
    { label: 'Diproses', value: kpi.diproses, dot: 'bg-sky-600', highlight: false },
    { label: 'Selesai', value: kpi.selesai, dot: 'bg-[#2E7D32]', highlight: false },
    { label: 'Prioritas Kritis', value: kpi.kritis, dot: 'bg-rose-600', highlight: kpi.kritis > 0 },
    { label: 'Disposisi WA', value: kpi.totalDisposisiWa, dot: 'bg-slate-600', highlight: false },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {items.map((item) => (
        <div
          key={item.label}
          className={`glass-card p-3.5 flex flex-col gap-1.5 transition-colors ${
            item.highlight ? 'border-rose-300 bg-rose-50/70' : ''
          }`}
        >
          <div className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full ${item.dot}`} />
            <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
              {item.label}
            </span>
          </div>
          <span className="text-xl font-bold text-slate-900 font-mono">{item.value}</span>
        </div>
      ))}
    </div>
  );
}
