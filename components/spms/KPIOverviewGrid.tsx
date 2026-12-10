import React from 'react';
import { SPMSMetrics } from '@/domain/spms';
import { Users, Zap, FileCheck, BrainCircuit, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface KPICardProps {
  label: string;
  value: string | number;
  subValue?: string;
  icon: React.ReactNode;
  trend?: { value: number; isGood: boolean };
  accentBg: string;
  accentText: string;
}

function KPICard({ label, value, subValue, icon, trend, accentBg, accentText }: KPICardProps) {
  return (
    <div className="glass-card p-4 flex flex-col justify-between transition-colors hover:border-slate-300">
      <div className="flex items-start justify-between mb-3">
        <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center', accentBg, accentText)}>
          {icon}
        </div>
        {trend && (
          <div
            className={cn(
              'flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border',
              trend.isGood
                ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            )}
          >
            {trend.value > 0 ? '▲' : '▼'} {Math.abs(trend.value)}%
          </div>
        )}
      </div>

      <div className="flex flex-col">
        <span className="text-2xl font-bold text-slate-900 font-mono leading-none">{value}</span>
        {subValue && <span className="text-[11px] text-slate-500 mt-1">{subValue}</span>}
      </div>

      <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-3">{label}</h3>
    </div>
  );
}

export function KPIOverviewGrid({ metrics }: { metrics: SPMSMetrics | null }) {
  if (!metrics) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="glass-card h-28 animate-pulse bg-slate-100" />
        ))}
      </div>
    );
  }

  const kpis = [
    {
      label: 'Indeks Kepuasan (IKM)',
      value: metrics.ikm.toFixed(1),
      subValue: metrics.ikmLabel,
      icon: <Users className="w-4 h-4" />,
      accentBg: 'bg-blue-50',
      accentText: 'text-[#0F4C81]',
      trend: { value: 2.4, isGood: true },
    },
    {
      label: 'Kepatuhan SLA',
      value: `${metrics.slaCompliance}%`,
      subValue: `${metrics.slaOnTime} Tepat Waktu`,
      icon: <FileCheck className="w-4 h-4" />,
      accentBg: 'bg-emerald-50',
      accentText: 'text-[#2E7D32]',
      trend: { value: 1.2, isGood: true },
    },
    {
      label: 'First Response Time',
      value: `${metrics.firstResponseTime}m`,
      subValue: 'Rata-rata respons awal',
      icon: <Zap className="w-4 h-4" />,
      accentBg: 'bg-amber-50',
      accentText: 'text-amber-700',
      trend: { value: -0.5, isGood: true },
    },
    {
      label: 'AI Response Rate',
      value: `${metrics.aiResponseRate}%`,
      subValue: `Akurasi KB: ${metrics.knowledgeAccuracy}%`,
      icon: <BrainCircuit className="w-4 h-4" />,
      accentBg: 'bg-sky-50',
      accentText: 'text-sky-700',
      trend: { value: 4.5, isGood: true },
    },
    {
      label: 'Penyelesaian Pengaduan',
      value: `${metrics.complaintResolutionRate}%`,
      subValue: `${metrics.resolvedComplaints}/${metrics.totalComplaints} Selesai`,
      icon: <AlertTriangle className="w-4 h-4" />,
      accentBg: 'bg-rose-50',
      accentText: 'text-rose-700',
      trend: { value: 2.1, isGood: true },
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
      {kpis.map((kpi, idx) => (
        <KPICard key={idx} {...kpi} />
      ))}
    </div>
  );
}
