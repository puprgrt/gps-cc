'use client';

import React from 'react';
import { Clock, CheckCircle, Loader2, MapPin, User, FileText, XCircle } from 'lucide-react';
import type { ComplaintTicket, ComplaintPriority, ComplaintStatus } from '@/domain/models';

interface ComplaintTableListProps {
  complaints: ComplaintTicket[];
  selectedTicket: ComplaintTicket | null;
  onSelectTicket: (ticket: ComplaintTicket) => void;
  loading: boolean;
}

const PRIORITY_CONFIG: Record<ComplaintPriority, { label: string; badgeBg: string; badgeText: string; dotColor: string }> = {
  KRITIS: { label: 'Kritis', badgeBg: 'bg-rose-50 border border-rose-200', badgeText: 'text-rose-700', dotColor: 'bg-rose-600' },
  TINGGI: { label: 'Tinggi', badgeBg: 'bg-amber-50 border border-amber-200', badgeText: 'text-amber-800', dotColor: 'bg-amber-500' },
  NORMAL: { label: 'Normal', badgeBg: 'bg-blue-50 border border-blue-200', badgeText: 'text-[#0F4C81]', dotColor: 'bg-[#0F4C81]' },
  RENDAH: { label: 'Rendah', badgeBg: 'bg-slate-100 border border-slate-200', badgeText: 'text-slate-600', dotColor: 'bg-slate-400' },
};

const STATUS_CONFIG: Record<ComplaintStatus, { label: string; icon: React.ReactNode; badgeBg: string; badgeText: string }> = {
  PENDING: { label: 'Menunggu', icon: <Clock className="w-3 h-3" />, badgeBg: 'bg-amber-50 border border-amber-200', badgeText: 'text-amber-800' },
  DIPROSES: { label: 'Diproses', icon: <Loader2 className="w-3 h-3 animate-spin" />, badgeBg: 'bg-sky-50 border border-sky-200', badgeText: 'text-sky-700' },
  SELESAI: { label: 'Selesai', icon: <CheckCircle className="w-3 h-3" />, badgeBg: 'bg-emerald-50 border border-emerald-200', badgeText: 'text-[#2E7D32]' },
  DITOLAK: { label: 'Ditolak', icon: <XCircle className="w-3 h-3" />, badgeBg: 'bg-rose-50 border border-rose-200', badgeText: 'text-rose-700' },
};

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

export function ComplaintTableList({
  complaints,
  selectedTicket,
  onSelectTicket,
  loading,
}: ComplaintTableListProps) {
  return (
    <div className="glass-card p-0 overflow-hidden flex flex-col h-[700px]">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
        <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
          Daftar Tiket Pengaduan ({complaints.length})
        </span>
        <span className="text-[11px] text-slate-500 font-mono">Sinkronisasi Realtime</span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
        {loading && complaints.length === 0 ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-6 h-6 text-[#0F4C81] animate-spin" />
            <span className="ml-2 text-xs text-slate-500">Memuat data pengaduan...</span>
          </div>
        ) : complaints.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center gap-2">
            <FileText className="w-10 h-10 text-slate-300" />
            <span className="text-sm text-slate-600 font-semibold">Belum ada tiket pengaduan ditemukan.</span>
            <span className="text-xs text-slate-400 max-w-xs">
              Tiket baru dari WA BOT PURI atau input manual operator akan muncul di sini.
            </span>
          </div>
        ) : (
          complaints.map((ticket) => {
            const pri = PRIORITY_CONFIG[ticket.prioritas] || PRIORITY_CONFIG.NORMAL;
            const sts = STATUS_CONFIG[ticket.status] || STATUS_CONFIG.PENDING;
            const isSelected = selectedTicket?.id === ticket.id;

            return (
              <button
                key={ticket.id}
                onClick={() => onSelectTicket(ticket)}
                className={`w-full flex items-start gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50/70 border-l-4 border-l-[#0F4C81]'
                    : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                }`}
              >
                <div className={`w-2.5 h-2.5 rounded-full ${pri.dotColor} shrink-0 mt-1.5`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                    <span className="text-[11px] font-mono text-[#0F4C81] font-bold">{ticket.nomorTiket}</span>
                    <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${pri.badgeBg} ${pri.badgeText}`}>
                      {ticket.prioritas}
                    </span>
                    <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded flex items-center gap-0.5 ${sts.badgeBg} ${sts.badgeText}`}>
                      {sts.icon} {sts.label}
                    </span>
                    {ticket.tindakLanjut && (
                      <span className="text-[9px] font-bold text-[#2E7D32] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                        {ticket.tindakLanjut.buktiLampiran && ticket.tindakLanjut.buktiLampiran.length > 0 ? 'Bukti Foto' : 'Terjawab'}
                      </span>
                    )}
                    <span className="text-[10px] font-medium text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded ml-auto">
                      {ticket.bidangLabel || ticket.bidang}
                    </span>
                  </div>

                  <p className="text-xs text-slate-900 font-semibold leading-snug line-clamp-2 mb-1.5">
                    {ticket.judul}
                  </p>

                  <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
                    <span className="flex items-center gap-1 text-slate-700 font-medium">
                      <User className="w-3 h-3 text-slate-400" /> {ticket.pelapor}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" /> {ticket.kecamatan || 'Garut Kota'}
                    </span>
                    <span className="text-slate-400 ml-auto font-mono text-[10px]">
                      {formatDate(ticket.createdAt)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
