'use client';

import React from 'react';
import {
  ClipboardCheck,
  Hammer,
  AlertTriangle,
  CheckCircle2,
  MessageCircle,
  Send,
} from 'lucide-react';
import type { UptFieldReportKpiSummary } from '@/domain/models';

interface UptPelaporanKpiCardsProps {
  kpi: UptFieldReportKpiSummary;
}

export function UptPelaporanKpiCards({ kpi }: UptPelaporanKpiCardsProps) {
  const cards = [
    {
      label: 'Total Laporan Lapangan',
      value: kpi.totalLaporan,
      sub: `${kpi.dariPortalWeb} via Web Portal`,
      icon: ClipboardCheck,
      accent: 'text-[#0F4C81] bg-blue-50 border-blue-200',
    },
    {
      label: 'Survei & Pengerjaan',
      value: kpi.survei + kpi.pengerjaan,
      sub: `${kpi.survei} Survei • ${kpi.pengerjaan} Pengerjaan`,
      icon: Hammer,
      accent: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    {
      label: 'Kendala / Eskalasi',
      value: kpi.kendala,
      sub: 'Butuh dukungan Bidang teknis',
      icon: AlertTriangle,
      accent: 'text-rose-700 bg-rose-50 border-rose-200',
    },
    {
      label: 'Selesai Dikerjakan',
      value: kpi.selesai,
      sub: 'Progres tuntas 100%',
      icon: CheckCircle2,
      accent: 'text-[#2E7D32] bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Masuk via WhatsApp',
      value: kpi.dariWhatsapp,
      sub: 'Auto-parse Format Baku & AI',
      icon: MessageCircle,
      accent: 'text-sky-700 bg-sky-50 border-sky-200',
    },
    {
      label: 'Auto-Forward WA Sukses',
      value: kpi.forwardBidangTerkirim,
      sub: `${kpi.forwardPelaporTerkirim} ke Pelapor • ${kpi.forwardBidangTerkirim} ke Bidang`,
      icon: Send,
      accent: 'text-[#0F4C81] bg-slate-50 border-slate-200',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div key={c.label} className="glass-card p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 leading-tight">
                {c.label}
              </span>
              <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${c.accent}`}>
                <Icon className="w-3.5 h-3.5" />
              </span>
            </div>
            <div>
              <div className="text-xl font-extrabold text-slate-900">{c.value}</div>
              <p className="text-[10px] text-slate-500 mt-0.5 truncate">{c.sub}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
