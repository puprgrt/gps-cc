'use client';

import React, { useState } from 'react';
import { BarChart3, Layers, ClipboardCheck } from 'lucide-react';
import { useSPMS } from '@/hooks/useSPMS';
import { DashboardFilters } from './DashboardFilters';
import { AITicker } from './AITicker';
import { KPIOverviewGrid } from './KPIOverviewGrid';
import { SmartServiceScoreCard } from './SmartServiceScoreCard';
import { BidangPerformanceTable } from './BidangPerformanceTable';
import { OperatorLeaderboard } from './OperatorLeaderboard';
import { SLAComplianceChart } from './SLAComplianceChart';
import { SentimentGauge } from './SentimentGauge';
import { NPSScoreCard } from './NPSScoreCard';
import { SurveyOverview } from './SurveyOverview';
import { AIPerformanceCard } from './AIPerformanceCard';
import { PerformanceHeatmap } from './PerformanceHeatmap';
import { TrendLineChart } from './TrendLineChart';
import { EarlyWarningTicker } from './EarlyWarningTicker';
import { AIRecommendationsPanel } from './AIRecommendationsPanel';
import { SKMTable } from './SKMTable';
import { cn } from '@/lib/utils';

type SpmsTab = 'ringkasan' | 'bidang' | 'skm';

export function SPMSLayout() {
  const store = useSPMS();
  const [activeTab, setActiveTab] = useState<SpmsTab>('ringkasan');

  return (
    <div className="flex flex-col gap-5 pb-10 w-full max-w-[1440px] mx-auto">
      {/* Header & Filters */}
      <div className="flex flex-col gap-3">
        <AITicker insights={store.insights} />
        <DashboardFilters
          period={store.filters.period}
          bidang={store.filters.bidang}
          layanan={store.filters.layanan}
          onPeriodChange={store.setFilterPeriod}
          onBidangChange={store.setFilterBidang}
          onLayananChange={store.setFilterLayanan}
        />
      </div>

      {/* Top Level: 5 Core KPIs */}
      <KPIOverviewGrid metrics={store.metrics} />

      {/* Focused Sub-Tabs (Mencegah 16 widget menumpuk dalam 1 layar) */}
      <div className="flex items-center gap-4 border-b border-slate-200 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('ringkasan')}
          className={cn(
            'inline-flex items-center gap-2 pb-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer -mb-px',
            activeTab === 'ringkasan'
              ? 'border-[#0F4C81] text-[#0F4C81]'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          )}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Ringkasan Skor &amp; Rekomendasi AI</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('bidang')}
          className={cn(
            'inline-flex items-center gap-2 pb-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer -mb-px',
            activeTab === 'bidang'
              ? 'border-[#0F4C81] text-[#0F4C81]'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          )}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Kinerja Bidang, Operator &amp; Heatmap</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('skm')}
          className={cn(
            'inline-flex items-center gap-2 pb-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer -mb-px',
            activeTab === 'skm'
              ? 'border-[#0F4C81] text-[#0F4C81]'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          )}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          <span>Survei Kepuasan (SKM) &amp; Sentimen</span>
        </button>
      </div>

      {/* TAB 1: RINGKASAN SKOR & REKOMENDASI */}
      {activeTab === 'ringkasan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4">
            <SmartServiceScoreCard sss={store.sss} />
          </div>
          <div className="lg:col-span-8">
            <TrendLineChart data={store.trendData} />
          </div>
          <div className="lg:col-span-4">
            <AIPerformanceCard ai={store.aiPerformance} />
          </div>
          <div className="lg:col-span-4">
            <EarlyWarningTicker warnings={store.earlyWarnings} />
          </div>
          <div className="lg:col-span-4">
            <AIRecommendationsPanel recommendations={store.recommendations} />
          </div>
        </div>
      )}

      {/* TAB 2: KINERJA BIDANG, OPERATOR & HEATMAP */}
      {activeTab === 'bidang' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <BidangPerformanceTable data={store.bidangPerformance} />
            <SLAComplianceChart data={store.bidangPerformance} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8">
              <PerformanceHeatmap data={store.heatmapData} />
            </div>
            <div className="lg:col-span-4">
              <OperatorLeaderboard operators={store.operatorPerformance} />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SURVEI & SENTIMEN */}
      {activeTab === 'skm' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <SentimentGauge metrics={store.metrics} />
            <NPSScoreCard metrics={store.metrics} />
            <SurveyOverview survey={store.surveyResults} />
          </div>
          <SKMTable />
        </div>
      )}
    </div>
  );
}
