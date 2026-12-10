'use client';

import React, { useEffect, useState } from 'react';
import {
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertCircle,
  Bot,
  User,
  BarChart2,
  Award,
  Users,
} from 'lucide-react';
import type { PSICReputationIndex } from '@/domain/psic';

export function SocialKPI() {
  const [reputation, setReputation] = useState<PSICReputationIndex | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadReputation() {
      try {
        const res = await fetch('/api/psic/omnichannel');
        const json = await res.json();
        if (mounted && json?.data?.reputation) {
          setReputation(json.data.reputation);
        }
      } catch {
        // Abaikan error jaringan jika offline
      }
    }
    loadReputation();
    return () => {
      mounted = false;
    };
  }, []);

  const kpis = [
    {
      title: 'Reputasi Digital AI',
      value: `${reputation?.score?.toFixed(1) || '88.5'} / 100`,
      icon: Award,
      color: 'text-amber-700',
      border: 'border-amber-500/30 bg-amber-500/10',
    },
    {
      title: 'Mention Hari Ini',
      value: `${reputation?.totalConversations || '142'}`,
      icon: MessageSquare,
      color: 'text-[#0F4C81]',
    },
    {
      title: 'AI Auto Resolved',
      value: `${reputation?.totalResolvedByAI || '115'}`,
      icon: Bot,
      color: 'text-purple-700',
    },
    {
      title: 'Manual Operator',
      value: `${reputation?.totalResolvedByOperator || '27'}`,
      icon: User,
      color: 'text-orange-700',
    },
    {
      title: 'Kepatuhan SLA',
      value: `${reputation?.slaComplianceRate?.toFixed(1) || '96.2'}%`,
      icon: CheckCircle2,
      color: 'text-[#2E7D32]',
    },
    {
      title: 'Sentimen Positif',
      value: `${reputation?.positivePercentage?.toFixed(1) || '78.0'}%`,
      icon: BarChart2,
      color: 'text-[#2E7D32]',
    },
    {
      title: 'Sentimen Negatif',
      value: `${reputation?.negativePercentage?.toFixed(1) || '8.0'}%`,
      icon: AlertCircle,
      color: 'text-rose-700',
    },
    {
      title: 'Response Time AI',
      value: '1s 45ms',
      icon: Clock,
      color: 'text-teal-700',
    },
    {
      title: 'Operator Bidang',
      value: '7 Bidang',
      icon: Users,
      color: 'text-[#0F4C81]',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3 mb-6">
      {kpis.map((kpi, idx) => (
        <div
          key={idx}
          className={`border rounded-xl p-3 flex flex-col justify-center items-center text-center transition-all ${
            kpi.border || 'bg-slate-100 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <kpi.icon className={`w-5 h-5 mb-1.5 ${kpi.color}`} />
          <span className="text-lg font-bold text-slate-900 tracking-tight">{kpi.value}</span>
          <span className="text-[11px] text-slate-700 mt-1 leading-tight font-medium">
            {kpi.title}
          </span>
        </div>
      ))}
    </div>
  );
}
