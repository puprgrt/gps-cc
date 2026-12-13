'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  MapPin, Phone, User, Clock, AlertTriangle, FileText,
  ShieldAlert, ExternalLink, ChevronDown, ChevronUp, CheckCircle,
  Loader2, XCircle, Send, Image as ImageIcon,
  Eye, X, MessageSquare, Check, Link2
} from 'lucide-react';
import type { ComplaintTicket, ComplaintPriority, ComplaintStatus, BidangPUPR } from '@/domain/models';
import { ForwardToBidangModal } from '@/components/whatsapp/ForwardToBidangModal';
import { ApiService } from '@/services/apiService';
import { CollapsibleSection, StatusIndicator } from '@/components/motion/MotionPrimitives';
import { MorphingPanel } from '@/components/ui/morphing-panel';
import { AnimatedDialog } from '@/components/ui/animated-dialog';

interface ComplaintDetailPanelProps {
  ticket: ComplaintTicket | null;
  defaultStaffName?: string;
  onClose: () => void;
  onRequestStatusChange: (status: ComplaintStatus) => void;
  onResolutionSaved?: (updatedTicket?: ComplaintTicket) => void;
}

const PRIORITY_CONFIG: Record<ComplaintPriority, { label: string; badgeBg: string; badgeText: string }> = {
  KRITIS: { label: 'Kritis', badgeBg: 'bg-rose-50 border border-rose-200', badgeText: 'text-rose-700' },
  TINGGI: { label: 'Tinggi', badgeBg: 'bg-amber-50 border border-amber-200', badgeText: 'text-amber-800' },
  NORMAL: { label: 'Normal', badgeBg: 'bg-blue-50 border border-blue-200', badgeText: 'text-[#0F4C81]' },
  RENDAH: { label: 'Rendah', badgeBg: 'bg-slate-100 border border-slate-200', badgeText: 'text-slate-600' },
};

const STATUS_CONFIG: Record<ComplaintStatus, { label: string; icon: React.ReactNode; badgeBg: string; badgeText: string }> = {
  PENDING: { label: 'Menunggu', icon: <Clock className="w-3 h-3" />, badgeBg: 'bg-amber-50 border border-amber-200', badgeText: 'text-amber-800' },
  DIPROSES: { label: 'Diproses', icon: <Clock className="w-3 h-3" />, badgeBg: 'bg-sky-50 border border-sky-200', badgeText: 'text-sky-700' },
  SELESAI: { label: 'Selesai', icon: <CheckCircle className="w-3 h-3" />, badgeBg: 'bg-emerald-50 border border-emerald-200', badgeText: 'text-[#2E7D32]' },
  DITOLAK: { label: 'Ditolak', icon: <XCircle className="w-3 h-3" />, badgeBg: 'bg-rose-50 border border-rose-200', badgeText: 'text-rose-700' },
};

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

export function ComplaintDetailPanel({
  ticket,
  defaultStaffName,
  onClose,
  onRequestStatusChange,
  onResolutionSaved,
}: ComplaintDetailPanelProps) {
  const [showBotSummary, setShowBotSummary] = useState(false);
  const [isForwardModalOpen, setIsForwardModalOpen] = useState(false);
  const [isAnswerModalOpen, setIsAnswerModalOpen] = useState(false);
  const [answerText, setAnswerText] = useState('');
  const [staffName, setStaffName] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isSubmittingAnswer, setIsSubmittingAnswer] = useState(false);
  const [notifyCitizen, setNotifyCitizen] = useState(true);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const pri = ticket ? PRIORITY_CONFIG[ticket.prioritas] || PRIORITY_CONFIG.NORMAL : PRIORITY_CONFIG.NORMAL;
  const sts = ticket ? STATUS_CONFIG[ticket.status] || STATUS_CONFIG.PENDING : STATUS_CONFIG.PENDING;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleResolutionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !answerText.trim()) return;

    setIsSubmittingAnswer(true);
    try {
      const attachments = [];
      if (photoPreview) {
        attachments.push({
          type: 'image' as const,
          url: photoPreview,
          base64: photoPreview,
          fileName: photoFile ? photoFile.name : `Bukti_Penanganan_${ticket.nomorTiket}.jpg`,
          mimetype: photoFile ? photoFile.type : 'image/jpeg',
          uploadedAt: new Date().toISOString()
        });
      }

      const res = await ApiService.submitComplaintResolution(ticket.id, {
        status: 'SELESAI',
        catatanPetugas: answerText,
        tindakLanjut: {
          jawabanPetugas: answerText,
          namaPetugas: staffName || defaultStaffName || 'Staf Teknis Dinas PUPR',
          nomorKontakPetugas: '',
          buktiLampiran: attachments
        },
        notifyCitizen: notifyCitizen
      });

      if (res && res.success) {
        onResolutionSaved?.(res.data);
        setIsAnswerModalOpen(false);
        setPhotoFile(null);
        setPhotoPreview(null);
      } else {
        alert(res?.error || 'Gagal menyimpan jawaban penanganan.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
      alert('Terjadi kesalahan: ' + msg);
    } finally {
      setIsSubmittingAnswer(false);
    }
  };

  const hasResolution = Boolean(ticket && (ticket.tindakLanjut || (ticket.buktiLampiran && ticket.buktiLampiran.length > 0)));

  return (
    <MorphingPanel activeKey={ticket?.id || 'empty'} variant="fadeOnly">
      {!ticket ? (
        <div className="glass-card p-6 flex flex-col items-center justify-center h-[700px] text-center gap-3">
          <FileText className="w-11 h-11 text-slate-300" />
          <span className="text-sm text-slate-700 font-semibold">Pilih Tiket Pengaduan</span>
          <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
            Klik salah satu tiket di daftar sebelah kiri untuk meninjau rincian pengaduan warga dan memperbarui status tindak lanjut.
          </p>
        </div>
      ) : (
        <div className="glass-card p-5 flex flex-col h-[700px] overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono text-[#0F4C81] font-bold">{ticket.nomorTiket}</span>
              <StatusIndicator statusKey={ticket.prioritas}>
                <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${pri.badgeBg} ${pri.badgeText}`}>
                  {ticket.prioritas}
                </span>
              </StatusIndicator>
              <StatusIndicator statusKey={ticket.status}>
                <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded flex items-center gap-0.5 ${sts.badgeBg} ${sts.badgeText}`}>
                  {sts.icon} {sts.label}
                </span>
              </StatusIndicator>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 transition-all active:scale-95 cursor-pointer font-medium"
            >
              Tutup
            </button>
          </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto space-y-3.5 py-3 pr-1 custom-scrollbar">
        <div>
          <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Judul Pengaduan</span>
          <h3 className="text-sm text-slate-900 font-bold leading-snug mt-0.5">{ticket.judul}</h3>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5 text-[11px]">
          <InfoRow icon={<User className="w-3.5 h-3.5" />} label="Pelapor" value={ticket.pelapor} />
          <InfoRow icon={<Phone className="w-3.5 h-3.5" />} label="Kontak WhatsApp" value={ticket.nomorKontak || '-'} />
          <InfoRow icon={<MapPin className="w-3.5 h-3.5" />} label="Lokasi & Kecamatan" value={`${ticket.lokasi} (${ticket.kecamatan || 'Garut'})`} />
          <InfoRow icon={<AlertTriangle className="w-3.5 h-3.5" />} label="Bidang Dinas PUPR" value={ticket.bidangLabel || ticket.bidang} />
          <InfoRow icon={<FileText className="w-3.5 h-3.5" />} label="Kategori" value={ticket.kategori} />
          <InfoRow icon={<Clock className="w-3.5 h-3.5" />} label="Waktu Masuk" value={formatDate(ticket.createdAt)} />
          <InfoRow icon={<User className="w-3.5 h-3.5" />} label="Petugas / Operator" value={ticket.assignedOperator || 'Belum ditugaskan'} />
        </div>

        {hasResolution && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-[#2E7D32] uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" /> Hasil &amp; Bukti Penanganan
              </span>
              <span className="text-[9px] bg-white text-[#2E7D32] px-2 py-0.5 rounded-full border border-emerald-200 font-semibold">
                SELESAI
              </span>
            </div>

            <p className="text-xs text-slate-800 leading-relaxed font-medium bg-white p-2.5 rounded-lg border border-emerald-200 whitespace-pre-line">
              &quot;{ticket.tindakLanjut?.jawabanPetugas || ticket.catatanPetugas}&quot;
            </p>

            <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500 border-t border-emerald-200 pt-2">
              <div>
                <span className="block">Petugas Penindak:</span>
                <span className="text-slate-900 font-semibold">{ticket.tindakLanjut?.namaPetugas || ticket.assignedOperator || 'Staf Dinas PUPR'}</span>
              </div>
              <div>
                <span className="block">Waktu Selesai:</span>
                <span className="text-slate-900 font-semibold">{ticket.tindakLanjut?.waktuSelesai ? formatDate(ticket.tindakLanjut.waktuSelesai) : '-'}</span>
              </div>
            </div>

            {(ticket.tindakLanjut?.buktiLampiran || ticket.buktiLampiran) && (
              <div className="pt-1">
                <span className="text-[9px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
                  Foto Bukti Penanganan Lapangan:
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(ticket.tindakLanjut?.buktiLampiran || ticket.buktiLampiran || []).map((att, idx) => {
                    const imgSrc = att.url || (att.base64?.startsWith('data:') ? att.base64 : (att.base64 ? `data:image/jpeg;base64,${att.base64}` : ''));
                    return (
                      <div
                        key={idx}
                        className="group relative rounded-lg overflow-hidden border border-slate-200 bg-white hover:border-[#2E7D32] transition-all cursor-pointer"
                        onClick={() => imgSrc && setPreviewImageUrl(imgSrc)}
                      >
                        {imgSrc ? (
                          <div className="relative h-24 w-full bg-slate-100 flex items-center justify-center overflow-hidden">
                            <img
                              src={imgSrc}
                              alt={att.fileName || 'Bukti Pekerjaan'}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <div className="absolute inset-0 bg-slate-50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1 text-slate-900 text-[10px] font-bold">
                              <Eye className="w-3.5 h-3.5" /> Lihat
                            </div>
                          </div>
                        ) : (
                          <div className="p-3 flex items-center gap-2 text-xs text-slate-700">
                            <FileText className="w-4 h-4 text-[#0F4C81] shrink-0" />
                            <span className="truncate text-[11px]">{att.fileName || 'Dokumen Bukti'}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 flex items-start gap-2.5 text-[11px] text-slate-700">
          <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-[#0F4C81]" />
          <div className="leading-relaxed">
            <span className="font-bold text-[#0F4C81] block">Integrasi WhatsApp Bot Staf / TRC:</span>
            <p className="mt-0.5 text-slate-600 text-[10px]">
              Kirim foto &amp; ketik <code className="bg-white border border-blue-200 px-1 py-0.5 rounded text-[#0F4C81] font-mono">JAWAB #{ticket.nomorTiket} [rincian]</code> di WA.
            </p>
          </div>
        </div>

        {ticket.deskripsi && ticket.deskripsi !== ticket.judul && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">Deskripsi Pesan Warga</span>
            <p className="text-xs text-slate-800 mt-1 italic leading-relaxed">
              &quot;{ticket.deskripsi}&quot;
            </p>
          </div>
        )}

        {ticket.sourceLinks && ticket.sourceLinks.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
            <span className="text-[10px] font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-[#0F4C81]" /> Sumber Tautan Terverifikasi ({ticket.sourceLinks.length})
            </span>
            <div className="space-y-2">
              {ticket.sourceLinks.map((srcLink, idx) => (
                <div key={`${srcLink.url}-${idx}`} className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-slate-900">
                      {srcLink.platform} {srcLink.authorHandle || srcLink.authorName ? `• ${srcLink.authorHandle || srcLink.authorName}` : ''}
                    </span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                      srcLink.status === 'VERIFIED' || srcLink.status === 'PARTIAL'
                        ? 'bg-emerald-50 text-[#2E7D32] border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}>
                      {srcLink.status}
                    </span>
                  </div>
                  {srcLink.caption && (
                    <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-3">
                      &quot;{srcLink.caption}&quot;
                    </p>
                  )}
                  <a
                    href={srcLink.resolvedUrl || srcLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-[#0F4C81] hover:underline break-all font-medium"
                  >
                    {srcLink.resolvedUrl || srcLink.url} <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {ticket.langkahPenanganan && (
          <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-3.5">
            <span className="text-[10px] font-bold text-[#0F4C81] uppercase tracking-wider flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" /> Rekomendasi Langkah Penanganan
            </span>
            <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">{ticket.langkahPenanganan}</p>
          </div>
        )}

        {!hasResolution && ticket.catatanPetugas && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Catatan Petugas</span>
            <p className="text-xs text-slate-800 mt-1 leading-relaxed">{ticket.catatanPetugas}</p>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          {ticket.source === 'WHATSAPP_BOT' ? (
            <span className="text-[10px] text-[#2E7D32] font-medium flex items-center gap-1">
              <ShieldAlert className="w-3 h-3" /> Tercatat oleh AI PURI (WhatsApp)
            </span>
          ) : (
            <span className="text-[10px] text-slate-500">Dicatat manual oleh operator</span>
          )}

          <Link
            href="/whatsapp"
            className="flex items-center gap-1 text-[10px] text-[#0F4C81] font-semibold hover:underline"
          >
            Buka WhatsApp Hub <ExternalLink className="w-2.5 h-2.5" />
          </Link>
        </div>

        {ticket.ringkasanBot && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowBotSummary(!showBotSummary)}
              aria-expanded={showBotSummary}
              className="w-full flex items-center justify-between px-3 py-2 bg-slate-50 hover:bg-slate-100 text-left text-[10px] font-bold text-slate-700 transition-colors cursor-pointer"
            >
              <span>Ringkasan AI PURI Lengkap</span>
              {showBotSummary ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
            <CollapsibleSection open={showBotSummary}>
              <div className="p-3 bg-white text-[10px] text-slate-700 font-mono whitespace-pre-wrap leading-relaxed max-h-52 overflow-y-auto border-t border-slate-200">
                {ticket.ringkasanBot}
              </div>
            </CollapsibleSection>
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="pt-3 border-t border-slate-200 shrink-0 space-y-2">
        <button
          onClick={() => {
            setAnswerText(ticket.tindakLanjut?.jawabanPetugas || ticket.catatanPetugas || '');
            setStaffName(ticket.tindakLanjut?.namaPetugas || ticket.assignedOperator || defaultStaffName || 'Staf Teknis Dinas PUPR');
            setIsAnswerModalOpen(true);
          }}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0F4C81] hover:bg-[#0B3A63] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
        >
          <CheckCircle className="w-3.5 h-3.5 text-[#F4B400]" />
          <span>{hasResolution ? 'Perbarui Jawaban & Bukti Penanganan' : 'Jawab & Lampirkan Bukti Penanganan'}</span>
        </button>

        <button
          onClick={() => setIsForwardModalOpen(true)}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#2E7D32] border border-emerald-200 text-xs font-bold rounded-lg transition-colors cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Forward Disposisi ke WA {ticket.bidangLabel || ticket.bidang}</span>
        </button>

        <div className="flex gap-2">
          {ticket.status !== 'DIPROSES' && ticket.status !== 'SELESAI' && (
            <button
              onClick={() => onRequestStatusChange('DIPROSES')}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Loader2 className="w-3 h-3" /> Proses
            </button>
          )}

          {ticket.status !== 'SELESAI' && (
            <button
              onClick={() => onRequestStatusChange('SELESAI')}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-[#2E7D32] hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              <CheckCircle className="w-3 h-3" /> Selesaikan
            </button>
          )}

          {ticket.status !== 'DITOLAK' && ticket.status !== 'SELESAI' && (
            <button
              onClick={() => onRequestStatusChange('DITOLAK')}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              Tolak
            </button>
          )}
        </div>
      </div>

      {/* MODAL JAWAB & LAMPIRKAN BUKTI PENANGANAN */}
      <AnimatedDialog
        open={isAnswerModalOpen}
        onClose={isSubmittingAnswer ? undefined : () => setIsAnswerModalOpen(false)}
        closeOnBackdrop={!isSubmittingAnswer}
        closeOnEscape={!isSubmittingAnswer}
        ariaLabel="Jawab Laporan dan Lampirkan Bukti"
        zIndexClass="z-50"
        panelClassName="my-auto w-full max-w-lg"
      >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-5 space-y-4 text-slate-900 w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-[#2E7D32]" />
                <h3 className="text-sm font-bold text-slate-900">Jawab Laporan &amp; Lampirkan Bukti</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAnswerModalOpen(false)}
                disabled={isSubmittingAnswer}
                aria-label="Tutup modal jawaban"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResolutionSubmit} className="space-y-3.5 text-xs">
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl space-y-1">
                <div className="flex justify-between font-mono text-[11px] text-[#0F4C81] font-bold">
                  <span>Tiket: {ticket.nomorTiket}</span>
                  <span className="text-slate-500">{ticket.bidangLabel || ticket.bidang}</span>
                </div>
                <div className="text-slate-900 font-semibold truncate">{ticket.judul}</div>
                <div className="text-[10px] text-slate-500">Pelapor: {ticket.pelapor} ({ticket.nomorKontak})</div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Nama Petugas / Tim Lapangan</label>
                <input
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Contoh: Ir. Asep (Koordinator TRC Bina Marga)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900 focus:bg-white focus:border-[#0F4C81] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Hasil / Keterangan Penanganan Teknis</label>
                <textarea
                  rows={4}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder="Jelaskan tindakan teknis yang telah diselesaikan di lapangan..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900 focus:bg-white focus:border-[#0F4C81] focus:outline-none leading-relaxed"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#2E7D32]" />
                  Foto Bukti Penanganan Lapangan
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-emerald-200 file:text-xs file:font-semibold file:bg-emerald-50 file:text-[#2E7D32] hover:file:bg-emerald-100 cursor-pointer"
                />

                {photoPreview && (
                  <div className="mt-2 relative rounded-xl overflow-hidden border border-emerald-300 w-full h-36 bg-slate-100">
                    <img src={photoPreview} alt="Preview Bukti" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoFile(null);
                        setPhotoPreview(null);
                      }}
                      className="absolute top-2 right-2 p-1 bg-rose-600 hover:bg-rose-700 text-white rounded-full text-xs cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="notifyCitizenCheck"
                  checked={notifyCitizen}
                  onChange={(e) => setNotifyCitizen(e.target.checked)}
                  className="accent-[#0F4C81] w-4 h-4 cursor-pointer"
                />
                <label htmlFor="notifyCitizenCheck" className="text-slate-700 font-medium cursor-pointer">
                  Kirim notifikasi otomatis &amp; foto bukti ke WhatsApp pelapor ({ticket.nomorKontak})
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAnswerModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAnswer}
                  className="px-5 py-2 bg-[#0F4C81] hover:bg-[#0B3A63] text-white font-bold rounded-lg flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingAnswer ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>{isSubmittingAnswer ? 'Menyimpan & Mengirim...' : 'Simpan & Kirim Jawaban'}</span>
                </button>
              </div>
            </form>
          </div>
      </AnimatedDialog>

      {/* LIGHTBOX PREVIEW */}
      <AnimatedDialog
        open={Boolean(previewImageUrl)}
        onClose={() => setPreviewImageUrl(null)}
        ariaLabel="Pratinjau Foto Bukti Lapangan"
        zIndexClass="z-50"
        overlayClassName="bg-slate-900/80"
        panelClassName="relative max-w-3xl max-h-[85vh] p-2 flex flex-col items-center"
      >
        {previewImageUrl && (
          <>
            <img
              src={previewImageUrl}
              alt="Foto Bukti Lapangan"
              className="max-h-[80vh] w-auto rounded-xl object-contain shadow-2xl border border-slate-200"
            />
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              aria-label="Tutup pratinjau foto"
              className="absolute -top-3 -right-3 p-2 bg-white border border-slate-200 text-slate-700 rounded-full hover:bg-rose-600 hover:text-white transition-colors shadow-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </>
        )}
      </AnimatedDialog>

      <ForwardToBidangModal
        isOpen={isForwardModalOpen}
        onClose={() => setIsForwardModalOpen(false)}
        onSuccess={() => {}}
        initialData={{
          type: ticket.prioritas === 'KRITIS' ? 'DARURAT' : 'PENGADUAN',
          bidang: (ticket.bidang as BidangPUPR) || 'BINA_MARGA',
          ticketNumber: ticket.nomorTiket,
          conversationId: ticket.conversationId,
          pelaporName: ticket.pelapor,
          pelaporPhone: ticket.nomorKontak,
          lokasi: ticket.lokasi,
          kecamatan: ticket.kecamatan,
          layanan: ticket.kategori,
          judul: ticket.judul || '',
          deskripsi: ticket.deskripsi || ticket.judul || '-',
          prioritas: ticket.prioritas,
          langkahPenanganan: ticket.langkahPenanganan,
          catatanDisposisi: ticket.catatanPetugas
        }}
      />
        </div>
      )}
    </MorphingPanel>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="text-[#0F4C81] shrink-0 mt-0.5">{icon}</span>
      <div className="flex flex-col min-w-0">
        <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider">{label}</span>
        <span className="text-xs text-slate-900 font-medium truncate">{value}</span>
      </div>
    </div>
  );
}
