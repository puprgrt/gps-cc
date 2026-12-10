'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Send,
  Users,
  Loader2,
} from 'lucide-react';
import { useUptWorkspace } from '@/hooks/useUptWorkspace';
import { UptHeaderBanner } from '@/components/upt/UptHeaderBanner';
import { UptKpiCards } from '@/components/upt/UptKpiCards';
import { BidangTicketQueue } from '@/components/bidang/BidangTicketQueue';
import { UptSecondaryTabs } from '@/components/upt/UptSecondaryTabs';
import { cn } from '@/lib/utils';

type UptSubTab = 'antrean' | 'disposisi' | 'direktori';

function UptPortalContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedUptId = searchParams.get('uptId');

  const {
    workspace,
    isLoading,
    isUpdating,
    error,
    actionFeedback,
    loadWorkspace,
    updateTicket,
    updateSettings,
    forwardTicketToWa,
    clearFeedback,
  } = useUptWorkspace();

  const [activeTab, setActiveTab] = useState<UptSubTab>('antrean');

  useEffect(() => {
    void loadWorkspace(requestedUptId || undefined);
  }, [requestedUptId, loadWorkspace]);

  const handleSwitchUpt = (uptId: string) => {
    router.push(`/upt?uptId=${encodeURIComponent(uptId)}`);
    void loadWorkspace(uptId);
  };

  if (isLoading && !workspace) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        <p className="text-xs text-slate-500 font-medium">Memuat Portal Dashboard UPT PUPR...</p>
      </div>
    );
  }

  if (error && !workspace) {
    return (
      <div className="max-w-2xl mx-auto mt-12 glass-card border border-rose-200 bg-rose-50 p-6 space-y-2">
        <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
          <AlertCircle className="w-5 h-5" />
          <span>Akses Portal UPT Tidak Tersedia</span>
        </div>
        <p className="text-xs text-rose-700/90 leading-relaxed">{error}</p>
      </div>
    );
  }

  if (!workspace) return null;

  const tabs: {
    id: UptSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'antrean',
      label: `Antrean Pengaduan Kec. ${workspace.kecamatan} (${workspace.complaints.length})`,
      icon: ClipboardList,
    },
    {
      id: 'disposisi',
      label: `Disposisi WA & Profil UPT (${workspace.forwardHistory.length})`,
      icon: Send,
    },
    {
      id: 'direktori',
      label: 'Direktori 42 UPT Kecamatan',
      icon: Users,
    },
  ];

  return (
    <div className="flex flex-col gap-5 pb-10 w-full max-w-[1440px] mx-auto">
      <UptHeaderBanner
        workspace={workspace}
        isLoading={isLoading}
        onRefresh={() => void loadWorkspace(workspace.uptId)}
        onSwitchUpt={handleSwitchUpt}
      />

      {actionFeedback && (
        <div
          className={cn(
            'p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3',
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          )}
        >
          <span className="flex items-center gap-2 font-medium">
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#2E7D32] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            {actionFeedback.message}
          </span>
          <button
            type="button"
            onClick={clearFeedback}
            className="text-[11px] font-semibold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      <UptKpiCards kpi={workspace.kpi} />

      <div className="flex flex-wrap items-center gap-4 border-b border-slate-200">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer -mb-px',
                active
                  ? 'border-[#0F4C81] text-[#0F4C81]'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'antrean' ? (
        <BidangTicketQueue
          complaints={workspace.complaints}
          defaultStaffName={workspace.contact.namaPejabat || workspace.namaUpt}
          isUpdating={isUpdating}
          onUpdateTicket={updateTicket}
          onForwardWa={forwardTicketToWa}
        />
      ) : (
        <UptSecondaryTabs
          key={`${workspace.uptId}-${workspace.lastSyncedAt}`}
          activeTab={activeTab}
          workspace={workspace}
          isUpdating={isUpdating}
          onSaveSettings={updateSettings}
          onSwitchUpt={handleSwitchUpt}
        />
      )}
    </div>
  );
}

export default function UptPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        </div>
      }
    >
      <UptPortalContent />
    </Suspense>
  );
}
