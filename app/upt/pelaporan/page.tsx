'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useUptPelaporan } from '@/hooks/useUptPelaporan';
import { UptHeaderBanner } from '@/components/upt/UptHeaderBanner';
import { UptPelaporanKpiCards } from '@/components/upt/UptPelaporanKpiCards';
import { UptFieldReportForm } from '@/components/upt/UptFieldReportForm';
import { UptFollowUpFormatCard } from '@/components/upt/UptFollowUpFormatCard';
import { UptFieldReportList } from '@/components/upt/UptFieldReportList';
import type { ComplaintTicket } from '@/domain/models';
import { cn } from '@/lib/utils';

function UptPelaporanContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedUptId = searchParams.get('uptId');

  const {
    data,
    isLoading,
    isSubmitting,
    isSendingFormat,
    error,
    actionFeedback,
    loadPelaporan,
    submitReport,
    sendFormatGuide,
    clearFeedback,
  } = useUptPelaporan();

  const [selectedTicket, setSelectedTicket] = useState<ComplaintTicket | null>(null);

  useEffect(() => {
    void loadPelaporan(requestedUptId || undefined);
  }, [requestedUptId, loadPelaporan]);

  const handleSwitchUpt = (uptId: string) => {
    setSelectedTicket(null);
    router.push(`/upt/pelaporan?uptId=${encodeURIComponent(uptId)}`);
    void loadPelaporan(uptId);
  };

  if (isLoading && !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        <p className="text-xs text-slate-500 font-medium">
          Memuat Halaman Pelaporan Pengerjaan &amp; Tindak Lanjut UPT...
        </p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="max-w-2xl mx-auto mt-12 glass-card border border-rose-200 bg-rose-50 p-6 space-y-2">
        <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
          <AlertCircle className="w-5 h-5" />
          <span>Akses Pelaporan Lapangan UPT Tidak Tersedia</span>
        </div>
        <p className="text-xs text-rose-700/90 leading-relaxed">{error}</p>
      </div>
    );
  }

  if (!data) return null;

  const { workspace, reports, reportKpi } = data;
  const activeTicket = selectedTicket || workspace.complaints[0] || null;
  const canBroadcastAll =
    workspace.viewerRole === 'super_admin' ||
    workspace.viewerRole === 'admin' ||
    workspace.viewerRole === 'operator';

  return (
    <div className="flex flex-col gap-5 pb-10 w-full max-w-[1440px] mx-auto">
      <UptHeaderBanner
        workspace={workspace}
        isLoading={isLoading}
        onRefresh={() => void loadPelaporan(workspace.uptId)}
        onSwitchUpt={handleSwitchUpt}
        activeMode="pelaporan"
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
            className="text-[11px] font-semibold underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      <UptPelaporanKpiCards kpi={reportKpi} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          <UptFieldReportForm
            key={workspace.uptId}
            uptId={workspace.uptId}
            kecamatan={workspace.kecamatan}
            defaultStaffName={workspace.contact.namaPejabat || workspace.namaUpt}
            complaints={workspace.complaints}
            isSubmitting={isSubmitting}
            onSelectTicket={setSelectedTicket}
            onSubmit={submitReport}
          />
        </div>

        <div className="lg:col-span-5">
          <UptFollowUpFormatCard
            uptId={workspace.uptId}
            namaUpt={workspace.namaUpt}
            namaPejabat={workspace.contact.namaPejabat || workspace.namaUpt}
            kecamatan={workspace.kecamatan}
            selectedTicket={activeTicket}
            canBroadcastAll={canBroadcastAll}
            isSendingFormat={isSendingFormat}
            onSendFormatGuide={sendFormatGuide}
          />
        </div>
      </div>

      <UptFieldReportList reports={reports} />
    </div>
  );
}

export default function UptPelaporanPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-[#0F4C81]" />
        </div>
      }
    >
      <UptPelaporanContent />
    </Suspense>
  );
}
