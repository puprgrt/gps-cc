'use client';

import React from 'react';
import type { PimpinanExecutiveSummary, PimpinanMode } from '@/domain/models';
import { StaggerGroup, StaggerItem } from '@/components/motion/MotionPrimitives';
import { AnimatedCard } from '@/components/ui/animated-card';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';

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
      decimals: 0,
      suffix: '',
      dot: 'bg-[#0F4C81]',
      highlight: false,
    },
    {
      label: 'Kritis Aktif',
      value: summary.kasusKritisAktif,
      decimals: 0,
      suffix: '',
      dot: 'bg-rose-600',
      highlight: summary.kasusKritisAktif > 0,
    },
    {
      label: 'Menunggu / Proses',
      value: summary.menungguVerifikasi + summary.sedangDiproses,
      decimals: 0,
      suffix: '',
      dot: 'bg-[#F4B400]',
      highlight: false,
    },
    {
      label: 'Tingkat Selesai',
      value: summary.tingkatPenyelesaianPersen,
      decimals: 0,
      suffix: '%',
      dot: 'bg-[#2E7D32]',
      highlight: false,
    },
    {
      label: isKadis ? 'Kepatuhan SLA' : 'Disposisi WA',
      value: isKadis ? summary.kepatuhanSlaPersen : summary.totalDisposisiWa,
      decimals: 0,
      suffix: isKadis ? '%' : '',
      dot: 'bg-sky-600',
      highlight: false,
    },
    {
      label: 'Skor IKM (SPMS)',
      value: summary.skorIkm,
      decimals: 1,
      suffix: '',
      dot: 'bg-teal-600',
      highlight: false,
    },
  ];

  return (
    <StaggerGroup className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {items.map((item) => (
        <StaggerItem key={item.label}>
          <AnimatedCard
            className={`p-3.5 flex flex-col gap-1.5 ${
              item.highlight ? 'border-rose-300 bg-rose-50/70' : ''
            }`}
          >
            <div className="flex items-center gap-1.5">
              <div className={`w-2 h-2 rounded-full ${item.dot}`} />
              <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                {item.label}
              </span>
            </div>
            <span className="text-xl font-bold text-slate-900 font-mono">
              <AnimatedNumber
                value={item.value}
                decimals={item.decimals}
                suffix={item.suffix}
              />
            </span>
          </AnimatedCard>
        </StaggerItem>
      ))}
    </StaggerGroup>
  );
}
