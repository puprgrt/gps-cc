'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  MapPin,
  Phone,
  User,
  Clock,
  CheckCircle2,
  Paperclip,
  Link2,
  ExternalLink,
  AlertTriangle,
  Eye,
  X,
} from 'lucide-react';
import type { ComplaintTicket, ComplaintStatus, BidangTicketUpdatePayload } from '@/domain/models';
import { BidangTicketReplyForm } from '@/components/bidang/BidangTicketReplyForm';
import { cn } from '@/lib/utils';

interface BidangTicketQueueProps {
  complaints: ComplaintTicket[];
  defaultStaffName?: string;
  isUpdating: boolean;
  onUpdateTicket: (payload: BidangTicketUpdatePayload) => Promise<boolean>;
  onForwardWa: (ticketId: string, catatan?: string) => Promise<boolean>;
}

const STATUS_STYLE: Record<ComplaintStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  DIPROSES: 'bg-sky-50 text-sky-700 border-sky-200',
  SELESAI: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DITOLAK: 'bg-rose-50 text-rose-700 border-rose-200',
};

const PRIORITY_STYLE: Record<string, string> = {
  KRITIS: 'bg-rose-50 text-rose-700 border-rose-200',
  TINGGI: 'bg-amber-50 text-amber-800 border-amber-200',
  NORMAL: 'bg-slate-100 text-slate-700 border-slate-200',
  RENDAH: 'bg-slate-100 text-slate-500 border-slate-200',
};

export function BidangTicketQueue({
  complaints,
  defaultStaffName = 'Tim Teknis Bidang PUPR',
  isUpdating,
  onUpdateTicket,
  onForwardWa,
}: BidangTicketQueueProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComplaintStatus>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(complaints[0]?.id || null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.nomorTiket.toLowerCase().includes(q) ||
        c.pelapor.toLowerCase().includes(q) ||
        c.lokasi.toLowerCase().includes(q) ||
        c.judul.toLowerCase().includes(q)
      );
    });
  }, [complaints, search, statusFilter]);

  const selectedTicket = useMemo(() => {
    return filtered.find((c) => c.id === selectedId) || filtered[0] || null;
  }, [filtered, selectedId]);

  const resolvedAttachments = selectedTicket
    ? selectedTicket.tindakLanjut?.buktiLampiran?.length
      ? selectedTicket.tindakLanjut.buktiLampiran
      : selectedTicket.buktiLampiran || []
    : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left List */}
      <div className="lg:col-span-5 glass-card flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 space-y-2.5 bg-slate-50/70">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor tiket, pelapor, lokasi..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F4C81]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'PENDING', 'DIPROSES', 'SELESAI', 'DITOLAK'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer',
                  statusFilter === st
                    ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                )}
              >
                {st === 'ALL' ? `Semua (${complaints.length})` : st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 max-h-[600px] overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <AlertTriangle className="w-5 h-5 text-slate-400 mx-auto" />
              <p>Belum ada tiket pengaduan untuk filter ini.</p>
            </div>
          ) : (
            filtered.map((item) => {
              const active = selectedTicket?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={cn(
                    'w-full text-left p-3.5 transition-colors cursor-pointer space-y-1',
                    active ? 'bg-blue-50/80 border-l-4 border-l-[#0F4C81]' : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold text-[#0F4C81]">{item.nomorTiket}</span>
                    <div className="flex items-center gap-1.5">
                      <span className={cn('text-[9px] px-1.5 py-0.5 rounded border font-semibold', PRIORITY_STYLE[item.prioritas] || PRIORITY_STYLE.NORMAL)}>
                        {item.prioritas}
                      </span>
                      <span className={cn('text-[9px] px-1.5 py-0.5 rounded border font-semibold', STATUS_STYLE[item.status])}>
                        {item.status}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 line-clamp-2">{item.judul}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                    <span className="truncate max-w-[65%]">{item.pelapor} • {item.kecamatan || item.lokasi}</span>
                    <span className="flex items-center gap-2 shrink-0">
                      {item.tindakLanjut && (
                        <span className="text-[9px] font-semibold text-[#2E7D32]">Terjawab</span>
                      )}
                      {item.buktiLampiran && item.buktiLampiran.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-slate-600">
                          <Paperclip className="w-3 h-3" /> {item.buktiLampiran.length}
                        </span>
                      )}
                      {item.sourceLinks && item.sourceLinks.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[#0F4C81]">
                          <Link2 className="w-3 h-3" /> {item.sourceLinks.length}
                        </span>
                      )}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Detail & Tindak Lanjut Web */}
      <div className="lg:col-span-7 glass-card p-5 flex flex-col justify-between gap-4">
        {!selectedTicket ? (
          <div className="py-16 text-center text-xs text-slate-500">
            Pilih salah satu tiket pengaduan di sebelah kiri untuk meninjau dan menjawab langsung di web.
          </div>
        ) : (
          <>
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold text-[#0F4C81]">{selectedTicket.nomorTiket}</span>
                    <span className={cn('text-[10px] px-2 py-0.5 rounded border font-semibold', PRIORITY_STYLE[selectedTicket.prioritas] || PRIORITY_STYLE.NORMAL)}>
                      {selectedTicket.prioritas}
                    </span>
                    <span className={cn('text-[10px] px-2 py-0.5 rounded border font-semibold', STATUS_STYLE[selectedTicket.status])}>
                      {selectedTicket.status}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1.5 leading-snug">{selectedTicket.judul}</h3>
                </div>
                <span className="text-[10px] text-slate-500 flex items-center gap-1 font-mono">
                  <Clock className="w-3 h-3" />
                  {new Date(selectedTicket.createdAt).toLocaleString('id-ID')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1"><User className="w-3 h-3" /> Pelapor</span>
                  <p className="font-semibold text-slate-900 mt-0.5 truncate">{selectedTicket.pelapor}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1"><Phone className="w-3 h-3" /> Kontak WA</span>
                  <p className="font-mono text-slate-800 mt-0.5 truncate">{selectedTicket.nomorKontak || '-'}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1"><MapPin className="w-3 h-3" /> Lokasi</span>
                  <p className="font-semibold text-slate-900 mt-0.5 truncate">{selectedTicket.lokasi}</p>
                </div>
              </div>

              {selectedTicket.deskripsi && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Kronologi / Pesan Laporan</span>
                  <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed max-h-28 overflow-y-auto custom-scrollbar">
                    {selectedTicket.deskripsi}
                  </p>
                </div>
              )}

              {selectedTicket.tindakLanjut && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-[#2E7D32] uppercase tracking-wider flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Jawaban Penanganan Bidang
                    </span>
                    <span className="text-slate-600 font-medium">
                      {selectedTicket.tindakLanjut.namaPetugas} • {new Date(selectedTicket.tindakLanjut.waktuSelesai).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 bg-white p-2.5 rounded-lg border border-emerald-200 whitespace-pre-wrap">
                    {selectedTicket.tindakLanjut.jawabanPetugas}
                  </p>
                  {resolvedAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {resolvedAttachments.map((att, idx) => {
                        const imgSrc =
                          att.url ||
                          (att.base64?.startsWith('data:')
                            ? att.base64
                            : att.base64
                              ? `data:image/jpeg;base64,${att.base64}`
                              : '');
                        return imgSrc ? (
                          <button
                            key={`${att.fileName}-${idx}`}
                            type="button"
                            onClick={() => setPreviewImageUrl(imgSrc)}
                            className="group relative w-24 h-16 rounded-lg overflow-hidden border border-emerald-300 bg-white cursor-pointer"
                          >
                            <img src={imgSrc} alt={att.fileName || 'Bukti'} className="w-full h-full object-cover" />
                            <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-semibold gap-1">
                              <Eye className="w-3 h-3" /> Lihat
                            </span>
                          </button>
                        ) : (
                          <span key={`${att.fileName}-${idx}`} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-emerald-200 text-[11px] text-slate-700">
                            <Paperclip className="w-3 h-3" /> {att.fileName || `Lampiran-${idx + 1}`}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {selectedTicket.sourceLinks && selectedTicket.sourceLinks.length > 0 && (
                <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-200 space-y-1.5">
                  <span className="text-[10px] font-bold text-[#0F4C81] flex items-center gap-1 uppercase tracking-wider">
                    <Link2 className="w-3.5 h-3.5" /> Sumber Tautan Terverifikasi
                  </span>
                  {selectedTicket.sourceLinks.map((lnk, idx) => (
                    <a
                      key={`${lnk.url}-${idx}`}
                      href={lnk.resolvedUrl || lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs text-[#0F4C81] hover:underline break-all font-medium"
                    >
                      <span>[{lnk.platform}] {lnk.resolvedUrl || lnk.url}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            <BidangTicketReplyForm
              key={selectedTicket.id}
              ticket={selectedTicket}
              defaultStaffName={defaultStaffName}
              isUpdating={isUpdating}
              onUpdateTicket={onUpdateTicket}
              onForwardWa={onForwardWa}
            />
          </>
        )}
      </div>

      {previewImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-xs"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh] p-2" onClick={(e) => e.stopPropagation()}>
            <img src={previewImageUrl} alt="Bukti Penanganan Bidang" className="max-h-[80vh] w-auto rounded-xl object-contain shadow-2xl" />
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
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
