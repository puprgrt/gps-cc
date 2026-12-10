'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  MessageCircle,
  Globe,
  Eye,
  X,
  Bot,
  Database,
} from 'lucide-react';
import type { UptFieldReport, UptFollowUpStage } from '@/domain/models';
import { cn } from '@/lib/utils';

interface UptFieldReportListProps {
  reports: UptFieldReport[];
}

const STAGE_BADGE: Record<UptFollowUpStage, string> = {
  SURVEI: 'bg-sky-50 text-sky-700 border-sky-200',
  PENGERJAAN: 'bg-amber-50 text-amber-800 border-amber-200',
  KENDALA: 'bg-rose-50 text-rose-700 border-rose-200',
  SELESAI: 'bg-emerald-50 text-[#2E7D32] border-emerald-200',
  DITOLAK: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function UptFieldReportList({ reports }: UptFieldReportListProps) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'ALL' | UptFollowUpStage>('ALL');
  const [channelFilter, setChannelFilter] = useState<'ALL' | 'WHATSAPP' | 'WEB'>('ALL');
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (stageFilter !== 'ALL' && r.tahap !== stageFilter) return false;
      if (
        channelFilter === 'WHATSAPP' &&
        r.sourceChannel !== 'WHATSAPP_UPT' &&
        r.sourceChannel !== 'WHATSAPP_BIDANG'
      ) {
        return false;
      }
      if (channelFilter === 'WEB' && r.sourceChannel !== 'WEB_PORTAL_UPT') {
        return false;
      }
      if (!q) return true;
      return (
        r.nomorTiket.toLowerCase().includes(q) ||
        r.uraianTindakan.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q) ||
        r.lokasi.toLowerCase().includes(q)
      );
    });
  }, [reports, search, stageFilter, channelFilter]);

  return (
    <div className="glass-card p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Pelaporan Lapangan &amp; Status Auto-Forward ({filtered.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Menampilkan laporan masuk dari WhatsApp UPT/Bidang dan input Web Portal beserta status terusannya.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari tiket, petugas, lokasi..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
            />
          </div>
          <select
            aria-label="Filter tahap"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'ALL' | UptFollowUpStage)}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 font-medium"
          >
            <option value="ALL">Semua Tahap</option>
            <option value="SURVEI">SURVEI</option>
            <option value="PENGERJAAN">PENGERJAAN</option>
            <option value="KENDALA">KENDALA</option>
            <option value="SELESAI">SELESAI</option>
          </select>
          <select
            aria-label="Filter sumber"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'ALL' | 'WHATSAPP' | 'WEB')}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 font-medium"
          >
            <option value="ALL">Semua Sumber</option>
            <option value="WHATSAPP">Via WhatsApp</option>
            <option value="WEB">Via Portal Web</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          Belum ada laporan pengerjaan lapangan yang tercatat untuk filter ini.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rpt) => {
            const isWa =
              rpt.sourceChannel === 'WHATSAPP_UPT' || rpt.sourceChannel === 'WHATSAPP_BIDANG';
            const imgAtt = rpt.attachments?.find((a) => a.type === 'image' && a.url);
            return (
              <div
                key={rpt.id}
                className="p-4 rounded-xl bg-slate-50/70 border border-slate-200 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold text-[#0F4C81]">
                      {rpt.nomorTiket}
                    </span>
                    <span
                      className={cn(
                        'text-[10px] px-2 py-0.5 rounded border font-bold',
                        STAGE_BADGE[rpt.tahap] || STAGE_BADGE.PENGERJAAN
                      )}
                    >
                      {rpt.tahap} ({rpt.progresPersen}%)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold">
                      {isWa ? (
                        <MessageCircle className="w-3 h-3 text-[#2E7D32]" />
                      ) : (
                        <Globe className="w-3 h-3 text-[#0F4C81]" />
                      )}
                      {rpt.sourceChannel === 'WHATSAPP_UPT'
                        ? 'WhatsApp UPT'
                        : rpt.sourceChannel === 'WHATSAPP_BIDANG'
                          ? 'WhatsApp Bidang'
                          : 'Portal Web UPT'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                      <Bot className="w-3 h-3" />
                      {rpt.parsedBy}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(rpt.createdAt).toLocaleString('id-ID')}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      rpt.tahap === 'SELESAI'
                        ? 'bg-[#2E7D32]'
                        : rpt.tahap === 'KENDALA'
                          ? 'bg-rose-500'
                          : 'bg-[#0F4C81]'
                    )}
                    style={{ width: `${rpt.progresPersen}%` }}
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-3 justify-between">
                  <div className="space-y-1 flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-900">{rpt.uraianTindakan}</p>
                    {rpt.kendala && (
                      <p className="text-[11px] text-rose-700 font-medium">
                        Kendala: {rpt.kendala}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Petugas: <span className="font-medium text-slate-800">{rpt.reporterName}</span> ({rpt.unitPelapor}) • Lokasi:{' '}
                      <span className="text-slate-700">{rpt.lokasi}</span>
                    </p>
                  </div>

                  {imgAtt && (
                    <button
                      type="button"
                      onClick={() => setPreviewImg(imgAtt.url)}
                      className="group relative w-24 h-16 rounded-lg overflow-hidden border border-slate-300 bg-white shrink-0 cursor-pointer"
                    >
                      <img src={imgAtt.url} alt="Bukti Lapangan" className="w-full h-full object-cover" />
                      <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-semibold gap-1">
                        <Eye className="w-3 h-3" /> Lihat
                      </span>
                    </button>
                  )}
                </div>

                {/* Auto-Forward Status Trail */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px]">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-[#2E7D32] border border-emerald-200 font-semibold">
                    <Database className="w-3 h-3" /> GPS Tercatat
                  </span>

                  <span
                    className={cn(
                      'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold',
                      rpt.forwardStatus.picBidang.sent
                        ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    )}
                    title={rpt.forwardStatus.picBidang.error || ''}
                  >
                    {rpt.forwardStatus.picBidang.sent ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <XCircle className="w-3 h-3 text-slate-400" />
                    )}
                    PIC Bidang:{' '}
                    {rpt.forwardStatus.picBidang.sent
                      ? `Terkirim (${rpt.forwardStatus.picBidang.targetName || rpt.bidang})`
                      : rpt.forwardStatus.picBidang.error || 'Dilewati'}
                  </span>

                  <span
                    className={cn(
                      'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold',
                      rpt.forwardStatus.pelapor.sent
                        ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    )}
                    title={rpt.forwardStatus.pelapor.error || ''}
                  >
                    {rpt.forwardStatus.pelapor.sent ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <XCircle className="w-3 h-3 text-slate-400" />
                    )}
                    Pelapor ({rpt.pelaporName}):{' '}
                    {rpt.forwardStatus.pelapor.sent
                      ? 'Terkirim'
                      : rpt.forwardStatus.pelapor.error || 'Dilewati'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-xs"
          onClick={() => setPreviewImg(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh] p-2" onClick={(e) => e.stopPropagation()}>
            <img
              src={previewImg}
              alt="Dokumentasi Tindak Lanjut Lapangan"
              className="max-h-[80vh] w-auto rounded-xl object-contain shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              aria-label="Tutup preview"
              className="absolute -top-3 -right-3 p-2 bg-white border border-slate-200 text-slate-800 rounded-full hover:bg-rose-600 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
