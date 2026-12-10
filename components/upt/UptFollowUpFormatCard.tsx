'use client';

import React, { useState, useMemo } from 'react';
import {
  Copy,
  Check,
  Send,
  Sparkles,
  ArrowRight,
  Loader2,
  Users,
} from 'lucide-react';
import { buildFollowUpTemplate } from '@/constants/followUpFormat';
import type { ComplaintTicket } from '@/domain/models';
import { cn } from '@/lib/utils';

interface UptFollowUpFormatCardProps {
  uptId: string;
  namaUpt: string;
  namaPejabat: string;
  kecamatan: string;
  selectedTicket: ComplaintTicket | null;
  canBroadcastAll: boolean;
  isSendingFormat: boolean;
  onSendFormatGuide: (mode: 'SINGLE_UPT' | 'ALL_UPT_AND_BIDANG', uptId?: string) => Promise<boolean>;
}

export function UptFollowUpFormatCard({
  uptId,
  namaUpt,
  namaPejabat,
  kecamatan,
  selectedTicket,
  canBroadcastAll,
  isSendingFormat,
  onSendFormatGuide,
}: UptFollowUpFormatCardProps) {
  const [roleView, setRoleView] = useState<'UPT' | 'BIDANG'>('UPT');
  const [copied, setCopied] = useState(false);

  const templateText = useMemo(() => {
    if (roleView === 'UPT') {
      return buildFollowUpTemplate({
        ticketNumber: selectedTicket?.nomorTiket || 'TKT-YYYYMMDD-001',
        unitPelapor: namaUpt,
        petugas: namaPejabat || `PIC ${namaUpt}`,
        status: 'PENGERJAAN',
        progres: 50,
        lokasi: selectedTicket?.lokasi || `Kec. ${kecamatan}`,
        tindakan: 'Penambalan jalan / pembersihan saluran telah dikerjakan.',
        kendala: 'Tidak ada',
      });
    }

    return buildFollowUpTemplate({
      ticketNumber: selectedTicket?.nomorTiket || 'TKT-YYYYMMDD-001',
      unitPelapor: selectedTicket?.bidangLabel || 'Bidang Bina Marga',
      petugas: 'Tim TRC Bidang PUPR',
      status: 'SELESAI',
      progres: 100,
      lokasi: selectedTicket?.lokasi || `Kec. ${kecamatan}`,
      tindakan: 'Penanganan teknis lapangan selesai dilakukan bersama UPT.',
      kendala: 'Tidak ada',
    });
  }, [roleView, selectedTicket, namaUpt, namaPejabat, kecamatan]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(templateText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="glass-card p-5 space-y-4">
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#F4B400]" />
            <span>Format Baku WA Tindak Lanjut</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dirancang agar AI &amp; bot PURI mengenali laporan UPT dan Tim Bidang secara presisi.
          </p>
        </div>
      </div>

      {/* Auto Workflow Chain */}
      <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between gap-1 text-[10px] font-bold text-[#0F4C81] flex-wrap">
        <span className="px-2 py-1 rounded bg-white border border-blue-200">1. UPT Kirim WA</span>
        <ArrowRight className="w-3 h-3 shrink-0" />
        <span className="px-2 py-1 rounded bg-white border border-blue-200">2. GPS Mencatat</span>
        <ArrowRight className="w-3 h-3 shrink-0" />
        <span className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-[#2E7D32]">
          3. Forward PIC Bidang &amp; Pelapor
        </span>
      </div>

      {/* Role Toggle */}
      <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
        <button
          type="button"
          onClick={() => setRoleView('UPT')}
          className={cn(
            'flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer',
            roleView === 'UPT' ? 'bg-white text-[#0F4C81] shadow-xs' : 'text-slate-600 hover:text-slate-900'
          )}
        >
          Format UPT Kecamatan
        </button>
        <button
          type="button"
          onClick={() => setRoleView('BIDANG')}
          className={cn(
            'flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer',
            roleView === 'BIDANG' ? 'bg-white text-[#0F4C81] shadow-xs' : 'text-slate-600 hover:text-slate-900'
          )}
        >
          Format Tim Bidang
        </button>
      </div>

      {/* Code block template */}
      <div className="relative rounded-xl bg-slate-900 text-slate-100 p-3.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
        {templateText}
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="mt-3 w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-sans font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Format Tersalin ke Clipboard' : 'Salin Format Baku'}</span>
        </button>
      </div>

      <div className="text-[11px] text-slate-600 space-y-1 bg-slate-50 border border-slate-200 rounded-xl p-3">
        <p className="font-bold text-slate-800">Panduan Singkat untuk WhatsApp:</p>
        <p>• Pilihan Status: <code className="font-mono text-[#0F4C81]">SURVEI</code>, <code className="font-mono text-[#0F4C81]">PENGERJAAN</code>, <code className="font-mono text-[#0F4C81]">KENDALA</code>, <code className="font-mono text-[#0F4C81]">SELESAI</code>.</p>
        <p>• Foto lapangan dapat dikirim langsung sebagai media dengan caption format baku di atas.</p>
        <p>• Ketik <code className="font-mono text-[#0F4C81]">FORMAT</code> di WhatsApp bot untuk memanggil format ini kapan saja.</p>
      </div>

      <div className="space-y-2 pt-1">
        <button
          type="button"
          disabled={isSendingFormat}
          onClick={() => void onSendFormatGuide('SINGLE_UPT', uptId)}
          className="w-full py-2 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#2E7D32] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {isSendingFormat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>Kirim Format Baku ke WA PIC {namaUpt}</span>
        </button>

        {canBroadcastAll && (
          <button
            type="button"
            disabled={isSendingFormat}
            onClick={() => void onSendFormatGuide('ALL_UPT_AND_BIDANG')}
            className="w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[#0F4C81] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isSendingFormat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Users className="w-3.5 h-3.5" />}
            <span>Bagikan Format Baku ke Semua PIC Bidang &amp; UPT Aktif</span>
          </button>
        )}
      </div>
    </div>
  );
}
