'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import { THEME_COLORS } from '@/constants/theme';
import { AnimatedCard } from '@/components/ui/animated-card';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';
import { useMotionPreferences } from '@/components/motion/MotionProvider';

interface MetricCardProps {
  title: string;
  subtitle: string;
  value: string;
  trend: string;
  sla: string;
  slaTarget: string;
  icon: React.ReactNode;
  color: string;
  data: number[];
}

export function MetricCard({ title, subtitle, value, trend, sla, slaTarget, icon, color, data }: MetricCardProps) {
  const { isMinimal } = useMotionPreferences();
  const hasTrendData = Array.isArray(data) && data.length > 0 && data.some((val) => val > 0);
  const chartData = hasTrendData
    ? data.map((val, i) => ({
        step: `Point ${i + 1}`,
        value: val,
      }))
    : [];

  const sanitizedId = title.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
  const numericCandidate = Number(value.replace(/[^\d.-]/g, '').replace(/\./g, ''));
  const isPureNumeric = /^\d[\d.,]*$/.test(value.trim()) && Number.isFinite(numericCandidate);

  const getChartColor = (colorStr: string) => {
    if (colorStr.includes('blue')) return THEME_COLORS.garutBlue;
    if (colorStr.includes('green')) return THEME_COLORS.garutGreen;
    if (colorStr.includes('yellow') || colorStr.includes('orange') || colorStr.includes('gold')) return THEME_COLORS.garutGold;
    if (colorStr.includes('red') || colorStr.includes('rose') || colorStr.includes('danger')) return THEME_COLORS.danger;
    if (colorStr.includes('cyan')) return '#0284C7';
    if (colorStr.includes('teal')) return '#0D9488';
    if (colorStr.includes('purple')) return '#7C3AED';
    return THEME_COLORS.info;
  };

  const strokeColor = getChartColor(color);

  return (
    <AnimatedCard className="p-4 flex flex-col justify-between group overflow-hidden">
      <div className="flex items-start gap-3">
        <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0 shadow-xs transition-transform duration-150 group-hover:scale-105', color)}>
          {icon}
        </div>
        <div className="flex-col overflow-hidden">
          <h3 className="font-bold text-slate-900 text-sm truncate">{title}</h3>
          <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>
        </div>
      </div>

      <div className="mt-4 flex items-end justify-between">
        <div className="text-2xl font-bold text-slate-900 font-mono">
          {isPureNumeric ? <AnimatedNumber value={numericCandidate} /> : value}
        </div>
        {trend && trend !== '0%' && (
          <div className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <span className="text-[10px]">▲</span> {trend}
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
        <span>SLA {sla}</span>
        <span className="text-[#0F4C81] font-semibold">Target {slaTarget}</span>
      </div>

      <div className="h-11 mt-3 -mx-1 -mb-1 relative flex items-center">
        {hasTrendData ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
              <defs>
                <linearGradient id={`gradient-${sanitizedId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    return (
                      <div className="bg-white border border-slate-200 px-2 py-1 rounded text-[10px] text-slate-900 shadow-sm font-mono">
                        {payload[0].value}
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={strokeColor}
                fillOpacity={1}
                fill={`url(#gradient-${sanitizedId})`}
                strokeWidth={2}
                isAnimationActive={!isMinimal}
                animationDuration={650}
                activeDot={{ r: 3.5, fill: strokeColor, stroke: '#FFFFFF', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="w-full px-1 flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-100 pt-2">
            <span>Belum ada histori tren harian</span>
          </div>
        )}
      </div>
    </AnimatedCard>
  );
}
