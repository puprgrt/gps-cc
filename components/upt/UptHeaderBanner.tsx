'use client';

import React from 'react';
import Link from 'next/link';
import { MapPin, RefreshCw, ExternalLink, ClipboardCheck, ArrowLeft } from 'lucide-react';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import type { UptWorkspaceData } from '@/domain/models';

interface UptHeaderBannerProps {
  workspace: UptWorkspaceData;
  isLoading: boolean;
  onRefresh: () => void;
  onSwitchUpt: (uptId: string) => void;
  activeMode?: 'portal' | 'pelaporan';
}

export function UptHeaderBanner({
  workspace,
  isLoading,
  onRefresh,
  onSwitchUpt,
  activeMode = 'portal',
}: UptHeaderBannerProps) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
          <MapPin className="w-5 h-5 text-[#0F4C81]" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              {workspace.namaUpt}
            </h1>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#2E7D32]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  workspace.contact.isActive ? 'bg-[#2E7D32]' : 'bg-amber-500'
                }`}
              />
              {workspace.contact.isActive ? 'Siaga Aktif' : 'Nonaktif'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            PIC: <span className="text-slate-800 font-medium">{workspace.contact.namaPejabat || '-'}</span> •{' '}
            <span className="font-mono text-slate-700">{workspace.akunEmail}</span> • WA{' '}
            <span className="font-mono text-slate-700">
              {workspace.contact.nomorWa ? `+${workspace.contact.nomorWa}` : 'Belum diatur'}
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {workspace.canSwitchUpt && (
          <select
            aria-label="Pilih UPT Kecamatan"
            value={workspace.uptId}
            onChange={(e) => onSwitchUpt(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 font-semibold focus:outline-none focus:border-[#0F4C81]"
          >
            {UPT_KECAMATAN_LIST.map((u) => (
              <option key={u.uptId} value={u.uptId}>
                Kec. {u.kecamatan}
              </option>
            ))}
          </select>
        )}

        {activeMode === 'portal' ? (
          <Link
            href={`/upt/pelaporan?uptId=${encodeURIComponent(workspace.uptId)}`}
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 text-xs text-[#2E7D32] font-semibold transition-colors"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Pelaporan Lapangan</span>
          </Link>
        ) : (
          <Link
            href={`/upt?uptId=${encodeURIComponent(workspace.uptId)}`}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
            <span>Portal Antrean UPT</span>
          </Link>
        )}

        {workspace.canSwitchUpt && (
          <Link
            href="/whatsapp/integrasi"
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 font-semibold transition-colors"
          >
            <span>Pengaturan WA UPT</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
          </Link>
        )}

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
