'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Building2, CheckCircle2, Loader2, ShieldAlert, BarChart3 } from 'lucide-react';
import { usePimpinanDashboard } from '@/hooks/usePimpinanDashboard';
import { PimpinanHeader } from '@/components/pimpinan/PimpinanHeader';
import { PimpinanExecutiveKpis } from '@/components/pimpinan/PimpinanExecutiveKpis';
import { PimpinanBidangMatrix } from '@/components/pimpinan/PimpinanBidangMatrix';
import { PimpinanEscalationPanel } from '@/components/pimpinan/PimpinanEscalationPanel';
import { PimpinanSimasetPanel } from '@/components/pimpinan/PimpinanSimasetPanel';
import { useSimasetData } from '@/components/command-center/simaset/useSimasetData';
import type { PimpinanMode } from '@/domain/models';
import { cn } from '@/lib/utils';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { MorphingPanel } from '@/components/ui/morphing-panel';
import { TRANSITION_PRESETS, resolveTransition } from '@/lib/motion/tokens';

type PimpinanTab = 'eskalasi' | 'kinerja' | 'simaset';

function PimpinanDashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const modeParam = searchParams.get('mode') as PimpinanMode | null;
  const [activeTab, setActiveTab] = useState<PimpinanTab>('eskalasi');
  const { isMinimal } = useMotionPreferences();

  const {
    dashboard,
    isLoading,
    isSubmitting,
    error,
    feedback,
    loadDashboard,
    sendInstruction,
    clearFeedback,
  } = usePimpinanDashboard();

  const { data: simasetData, loading: simasetLoading, reload: reloadSimaset } = useSimasetData({
    refreshIntervalMs: 60000,
  });

  useEffect(() => {
    loadDashboard(modeParam || undefined);
  }, [modeParam, loadDashboard]);

  const handleSwitchMode = (mode: PimpinanMode) => {
    router.push(`/pimpinan?mode=${mode}`);
    loadDashboard(mode);
  };

  const handleExportCsv = () => {
    if (!dashboard) return;
    const headers = ['Bidang', 'Pejabat PIC', 'Email', 'Total Tiket', 'Pending', 'Diproses', 'Selesai', 'Kritis', 'Disposisi WA', 'SLA %'];
    const rows = dashboard.bidangPerformance.map((r) => [
      `"${r.namaBidang}"`,
      `"${r.namaPejabat}"`,
      `"${r.email}"`,
      r.totalTiket,
      r.pending,
      r.diproses,
      r.selesai,
      r.kritis,
      r.totalDisposisiWa,
      `${r.tingkatPenyelesaianPersen}%`,
    ]);
    const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `ringkasan-pimpinan-pupr-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (isLoading && !dashboard) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        <p className="text-xs text-slate-500 font-medium">Memuat Dashboard Eksekutif Pimpinan...</p>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="max-w-2xl mx-auto mt-12 glass-card border border-rose-200 bg-rose-50 p-6 space-y-2">
        <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
          <AlertCircle className="w-5 h-5" />
          <span>Akses Dashboard Pimpinan Ditolak</span>
        </div>
        <p className="text-xs text-rose-700/90 leading-relaxed">{error}</p>
      </div>
    );
  }

  if (!dashboard) return null;

  return (
    <div className="flex flex-col gap-5 pb-10 w-full max-w-[1440px] mx-auto">
      <PimpinanHeader
        dashboard={dashboard}
        isLoading={isLoading}
        onRefresh={() => {
          loadDashboard(dashboard.mode);
          void reloadSimaset();
        }}
        onSwitchMode={handleSwitchMode}
        onExportCsv={handleExportCsv}
      />

      <AnimatePresence initial={false}>
        {feedback && (
          <motion.div
            initial={isMinimal ? { opacity: 0 } : { opacity: 0, y: -4 }}
            animate={isMinimal ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={resolveTransition(TRANSITION_PRESETS.dropdown, isMinimal)}
            className={cn(
              'p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3',
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            )}
          >
            <span className="flex items-center gap-2 font-medium">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-[#2E7D32] shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              {feedback.message}
            </span>
            <button type="button" onClick={clearFeedback} className="text-[11px] font-semibold underline cursor-pointer">
              Tutup
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <PimpinanExecutiveKpis summary={dashboard.summary} mode={dashboard.mode} />

      {/* Focused 3-Tab Navigation */}
      <div className="flex flex-wrap items-center gap-4 border-b border-slate-200">
        {(
          [
            {
              id: 'eskalasi',
              icon: ShieldAlert,
              label: `Prioritas & Arahan Pimpinan (${dashboard.priorityEscalations.length})`,
              testId: 'pimpinan-tab-eskalasi',
            },
            {
              id: 'kinerja',
              icon: BarChart3,
              label: 'Kinerja 7 Bidang & Wilayah',
              testId: 'pimpinan-tab-kinerja',
            },
            {
              id: 'simaset',
              icon: Building2,
              label: `Aset & Pemeliharaan (SIMASET · ${simasetData.summary.totalAssets})`,
              testId: 'pimpinan-tab-simaset',
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={tab.testId}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'relative inline-flex items-center gap-2 pb-2.5 text-xs font-semibold transition-colors cursor-pointer',
                active ? 'text-[#0F4C81]' : 'text-slate-500 hover:text-slate-900'
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {active && (
                <motion.span
                  layoutId={isMinimal ? undefined : 'pimpinan-tab-underline'}
                  transition={resolveTransition(TRANSITION_PRESETS.morph, isMinimal)}
                  className="absolute bottom-0 inset-x-0 h-0.5 bg-[#0F4C81] rounded-full"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      <MorphingPanel activeKey={activeTab} variant="fadeUp">
        {activeTab === 'eskalasi' ? (
          <PimpinanEscalationPanel
            mode={dashboard.mode}
            escalations={dashboard.priorityEscalations}
            recentDispositions={dashboard.recentDispositions}
            isSubmitting={isSubmitting}
            onSubmitInstruction={sendInstruction}
          />
        ) : activeTab === 'kinerja' ? (
          <PimpinanBidangMatrix
            rows={dashboard.bidangPerformance}
            hotspots={dashboard.kecamatanHotspots}
          />
        ) : (
          <PimpinanSimasetPanel summary={simasetData.summary} loading={simasetLoading} />
        )}
      </MorphingPanel>
    </div>
  );
}

export default function PimpinanDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        </div>
      }
    >
      <PimpinanDashboardContent />
    </Suspense>
  );
}
