'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, RefreshCw, Download, ExternalLink } from 'lucide-react';
import type { PimpinanDashboardData, PimpinanMode } from '@/domain/models';

interface PimpinanHeaderProps {
  dashboard: PimpinanDashboardData;
  isLoading: boolean;
  onRefresh: () => void;
  onSwitchMode: (mode: PimpinanMode) => void;
  onExportCsv: () => void;
}

export function PimpinanHeader({
  dashboard,
  isLoading,
  onRefresh,
  onSwitchMode,
  onExportCsv,
}: PimpinanHeaderProps) {
  const isKadis = dashboard.mode === 'KEPALA_DINAS';
  const canSwitchMode = dashboard.viewerRole === 'super_admin' || dashboard.viewerRole === 'admin';

  return (
    <div className="flex items-center justify-between flex-wrap gap-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
          <Building2 className="w-5 h-5 text-[#0F4C81]" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              {isKadis
                ? 'Dashboard Eksekutif Kepala Dinas PUPR'
                : 'Dashboard Koordinasi Sekretaris Dinas PUPR'}
            </h1>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#2E7D32]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D32]" />
              {dashboard.summary.totalBidangAktif}/7 Bidang Aktif
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {dashboard.viewerName}
            {dashboard.viewerEmail ? (
              <>
                {' '}• <span className="font-mono text-slate-700">{dashboard.viewerEmail}</span>
              </>
            ) : null}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {canSwitchMode && (
          <select
            aria-label="Perspektif Pimpinan"
            value={dashboard.mode}
            onChange={(e) => onSwitchMode(e.target.value as PimpinanMode)}
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 font-semibold focus:outline-none focus:border-[#0F4C81]"
          >
            <option value="KEPALA_DINAS">Kepala Dinas</option>
            <option value="SEKRETARIS_DINAS">Sekretaris Dinas</option>
          </select>
        )}

        <Link
          href="/bidang"
          className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 font-semibold transition-colors"
        >
          <span>Portal 7 Bidang</span>
          <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
        </Link>

        <button
          type="button"
          onClick={onExportCsv}
          className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 font-semibold transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#2E7D32]" />
          <span>Ekspor CSV</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="flex items-center gap-1.5 px-3 py-2 bg-[#0F4C81] hover:bg-[#0B3A63] rounded-lg text-xs text-white font-semibold transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Segarkan</span>
        </button>
      </div>
    </div>
  );
}
