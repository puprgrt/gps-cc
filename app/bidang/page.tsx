'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  MessageSquare,
  Send,
  BookOpen,
  Users,
  Loader2,
} from 'lucide-react';
import { useBidangWorkspace } from '@/hooks/useBidangWorkspace';
import { useBidangChat } from '@/hooks/useBidangChat';
import { BidangHeaderBanner } from '@/components/bidang/BidangHeaderBanner';
import { BidangKpiCards } from '@/components/bidang/BidangKpiCards';
import { BidangTicketQueue } from '@/components/bidang/BidangTicketQueue';
import { BidangChatWorkspace } from '@/components/bidang/BidangChatWorkspace';
import { BidangSecondaryTabs } from '@/components/bidang/BidangSecondaryTabs';
import type { BidangPUPR } from '@/domain/models';
import { cn } from '@/lib/utils';

type BidangSubTab = 'antrean' | 'chat' | 'disposisi' | 'layanan' | 'direktori';

function BidangPortalContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedBidang = searchParams.get('bidang') as BidangPUPR | null;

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
  } = useBidangWorkspace();

  const [activeTab, setActiveTab] = useState<BidangSubTab>('antrean');

  useEffect(() => {
    loadWorkspace(requestedBidang || undefined);
  }, [requestedBidang, loadWorkspace]);

  const handleSwitchBidang = (bidang: BidangPUPR) => {
    router.push(`/bidang?bidang=${bidang}`);
    loadWorkspace(bidang);
  };

  if (isLoading && !workspace) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        <p className="text-xs text-slate-500 font-medium">Memuat Portal Kerja Role Bidang...</p>
      </div>
    );
  }

  if (error && !workspace) {
    return (
      <div className="max-w-2xl mx-auto mt-12 glass-card border border-rose-200 bg-rose-50 p-6 space-y-2">
        <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
          <AlertCircle className="w-5 h-5" />
          <span>Akses Portal Bidang Tidak Tersedia</span>
        </div>
        <p className="text-xs text-rose-700/90 leading-relaxed">{error}</p>
      </div>
    );
  }

  if (!workspace) return null;

  const waitingAlerts = (workspace.operatorAlerts || []).filter((al) => al.alertStatus === 'WAITING');

  const tabs: { id: BidangSubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'antrean', label: `Antrean Pengaduan (${workspace.complaints.length})`, icon: ClipboardList },
    {
      id: 'chat',
      label:
        waitingAlerts.length > 0
          ? `Ruang Chat WA (${waitingAlerts.length} Menunggu PIC)`
          : 'Ruang Chat WA',
      icon: MessageSquare,
    },
    { id: 'disposisi', label: `Disposisi WA & Profil (${workspace.forwardHistory.length})`, icon: Send },
    { id: 'layanan', label: 'Layanan & SOP', icon: BookOpen },
    { id: 'direktori', label: 'Direktori 7 Bidang', icon: Users },
  ];

  return (
    <div className="flex flex-col gap-5 pb-10 w-full max-w-[1440px] mx-auto">
      <BidangHeaderBanner
        workspace={workspace}
        isLoading={isLoading}
        onRefresh={() => loadWorkspace(workspace.bidang)}
        onSwitchBidang={handleSwitchBidang}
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
          <button type="button" onClick={clearFeedback} className="text-[11px] font-semibold underline cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      <BidangKpiCards kpi={workspace.kpi} />

      {waitingAlerts.length > 0 && (
        <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <h3 className="text-xs font-bold text-amber-950">
                Pemberitahuan Komunikasi PIC Bidang ({waitingAlerts.length} Pengadu Menunggu)
              </h3>
              <p className="text-xs text-amber-900">
                Pengadu <strong>{waitingAlerts[0].citizenName}</strong> ({waitingAlerts[0].citizenPhone}) membutuhkan komunikasi langsung dengan PIC {workspace.namaBidang}: &ldquo;{waitingAlerts[0].lastMessageText.slice(0, 120)}&rdquo;
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              useBidangChat.getState().setActiveThread(waitingAlerts[0].citizenConvId);
              setActiveTab('chat');
            }}
            className="px-4 py-2 rounded-xl bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
          >
            Buka Ruang Chat & Balas
          </button>
        </div>
      )}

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
          defaultStaffName={workspace.contact.namaPejabat || `Tim ${workspace.namaBidang}`}
          isUpdating={isUpdating}
          onUpdateTicket={updateTicket}
          onForwardWa={forwardTicketToWa}
        />
      ) : activeTab === 'chat' ? (
        <BidangChatWorkspace bidang={workspace.bidang} namaBidang={workspace.namaBidang} />
      ) : (
        <BidangSecondaryTabs
          key={`${workspace.bidang}-${workspace.lastSyncedAt}`}
          activeTab={activeTab}
          workspace={workspace}
          isUpdating={isUpdating}
          onSaveSettings={updateSettings}
          onSwitchBidang={handleSwitchBidang}
        />
      )}
    </div>
  );
}

export default function BidangPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        </div>
      }
    >
      <BidangPortalContent />
    </Suspense>
  );
}
