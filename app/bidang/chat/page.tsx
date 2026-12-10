'use client';

import React, { useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, BellRing, Loader2 } from 'lucide-react';
import { useBidangWorkspace } from '@/hooks/useBidangWorkspace';
import { useBidangChat } from '@/hooks/useBidangChat';
import { BidangHeaderBanner } from '@/components/bidang/BidangHeaderBanner';
import { BidangChatWorkspace } from '@/components/bidang/BidangChatWorkspace';
import type { BidangPUPR } from '@/domain/models';

function BidangChatPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedBidang = searchParams.get('bidang') as BidangPUPR | null;

  const { workspace, isLoading, error, loadWorkspace } = useBidangWorkspace();

  useEffect(() => {
    void loadWorkspace(requestedBidang || undefined);
  }, [requestedBidang, loadWorkspace]);

  const handleSwitchBidang = (bidang: BidangPUPR) => {
    router.push(`/bidang/chat?bidang=${bidang}`);
    void loadWorkspace(bidang);
  };

  if (isLoading && !workspace) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        <p className="text-xs text-slate-500 font-medium">Memuat Ruang Chat WhatsApp Bidang...</p>
      </div>
    );
  }

  if (error && !workspace) {
    return (
      <div className="max-w-2xl mx-auto mt-12 bg-rose-50 border border-rose-200 rounded-2xl p-6 space-y-2">
        <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
          <AlertCircle className="w-5 h-5" />
          <span>Akses Ruang Chat Bidang Tidak Tersedia</span>
        </div>
        <p className="text-xs text-rose-700/90 leading-relaxed">{error}</p>
      </div>
    );
  }

  if (!workspace) return null;

  const waitingAlerts = (workspace.operatorAlerts || []).filter(
    (al) => al.alertStatus === 'WAITING'
  );

  return (
    <div className="flex flex-col gap-5 pb-10 w-full max-w-[1440px] mx-auto">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={requestedBidang ? `/bidang?bidang=${requestedBidang}` : '/bidang'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C81] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Portal {workspace.namaBidang}</span>
        </Link>
      </div>

      <BidangHeaderBanner
        workspace={workspace}
        isLoading={isLoading}
        onRefresh={() => {
          void loadWorkspace(workspace.bidang);
          void useBidangChat.getState().loadChat(workspace.bidang);
        }}
        onSwitchBidang={handleSwitchBidang}
      />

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
                Pengadu <strong>{waitingAlerts[0].citizenName}</strong> ({waitingAlerts[0].citizenPhone}) membutuhkan komunikasi langsung dengan PIC {workspace.namaBidang}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => useBidangChat.getState().setActiveThread(waitingAlerts[0].citizenConvId)}
            className="px-4 py-2 rounded-xl bg-[#0F4C81] hover:bg-[#0B3B65] text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
          >
            Pilih Chat Pengadu
          </button>
        </div>
      )}

      <BidangChatWorkspace bidang={workspace.bidang} namaBidang={workspace.namaBidang} />
    </div>
  );
}

export default function BidangChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        </div>
      }
    >
      <BidangChatPageContent />
    </Suspense>
  );
}
