'use client';

import React from 'react';
import type { PimpinanExecutiveSummary, PimpinanMode } from '@/domain/models';

interface PimpinanExecutiveKpisProps {
  summary: PimpinanExecutiveSummary;
  mode: PimpinanMode;
}

export function PimpinanExecutiveKpis({ summary, mode }: PimpinanExecutiveKpisProps) {
  const isKadis = mode === 'KEPALA_DINAS';

  const items = [
    {
      label: 'Total Pengaduan',
      value: summary.totalPengaduan,
      dot: 'bg-[#0F4C81]',
      highlight: false,
    },
    {
      label: 'Kritis Aktif',
      value: summary.kasusKritisAktif,
      dot: 'bg-rose-600',
      highlight: summary.kasusKritisAktif > 0,
    },
    {
      label: 'Menunggu / Proses',
      value: summary.menungguVerifikasi + summary.sedangDiproses,
      dot: 'bg-[#F4B400]',
      highlight: false,
    },
    {
      label: 'Tingkat Selesai',
      value: `${summary.tingkatPenyelesaianPersen}%`,
      dot: 'bg-[#2E7D32]',
      highlight: false,
    },
    {
      label: isKadis ? 'Kepatuhan SLA' : 'Disposisi WA',
      value: isKadis ? `${summary.kepatuhanSlaPersen}%` : summary.totalDisposisiWa,
      dot: 'bg-sky-600',
      highlight: false,
    },
    {
      label: 'Skor IKM (SPMS)',
      value: summary.skorIkm.toFixed(1),
      dot: 'bg-teal-600',
      highlight: false,
    },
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
