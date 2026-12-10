'use client';

import React, { useState } from 'react';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  Send,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import type { ComplaintTicket, ComplaintStatus, ComplaintAttachment, BidangTicketUpdatePayload } from '@/domain/models';

interface BidangTicketReplyFormProps {
  ticket: ComplaintTicket;
  defaultStaffName: string;
  isUpdating: boolean;
  onUpdateTicket: (payload: BidangTicketUpdatePayload) => Promise<boolean>;
  onForwardWa: (ticketId: string, catatan?: string) => Promise<boolean>;
}

export function BidangTicketReplyForm({
  ticket,
  defaultStaffName,
  isUpdating,
  onUpdateTicket,
  onForwardWa,
}: BidangTicketReplyFormProps) {
  const [draftCatatanById, setDraftCatatanById] = useState<Record<string, string>>({});
  const [draftStaffById, setDraftStaffById] = useState<Record<string, string>>({});
  const [draftPhotoById, setDraftPhotoById] = useState<Record<string, { preview: string; fileName: string; mimetype: string } | null>>({});
  const [notifyCitizen, setNotifyCitizen] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const catatan =
    draftCatatanById[ticket.id] ??
    ticket.tindakLanjut?.jawabanPetugas ??
    ticket.catatanPetugas ??
    '';

  const staffName =
    draftStaffById[ticket.id] ??
    ticket.tindakLanjut?.namaPetugas ??
    ticket.assignedOperator ??
    defaultStaffName;

  const photoDraft = draftPhotoById[ticket.id] || null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setUploadError('Ukuran foto maksimal 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        setDraftPhotoById((prev) => ({
          ...prev,
          [ticket.id]: {
            preview: result,
            fileName: file.name,
            mimetype: file.type || 'image/jpeg',
          },
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAction = async (status: ComplaintStatus) => {
    const attachments: ComplaintAttachment[] = photoDraft
      ? [
          {
            type: 'image',
            url: photoDraft.preview,
            base64: photoDraft.preview,
            fileName: photoDraft.fileName,
            mimetype: photoDraft.mimetype,
            uploadedAt: new Date().toISOString(),
          },
        ]
      : [];

    const ok = await onUpdateTicket({
      ticketId: ticket.id,
      status,
      namaPetugas: staffName.trim() || defaultStaffName,
      catatanPetugas: catatan.trim() || undefined,
      jawabanPetugas:
        status === 'SELESAI'
          ? catatan.trim() || 'Laporan telah ditindaklanjuti dan diselesaikan oleh tim teknis bidang.'
          : catatan.trim() || undefined,
      buktiLampiran: attachments.length > 0 ? attachments : undefined,
      notifyCitizen,
    });

    if (ok && photoDraft) {
      setDraftPhotoById((prev) => ({ ...prev, [ticket.id]: null }));
    }
  };

  return (
    <div className="pt-3 border-t border-slate-200 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="bidang-staff-name" className="block text-[11px] font-bold text-slate-700 mb-1">
            Petugas / Tim Penindak
          </label>
          <input
            id="bidang-staff-name"
            type="text"
            value={staffName}
            onChange={(e) => setDraftStaffById((prev) => ({ ...prev, [ticket.id]: e.target.value }))}
            placeholder="Nama petugas / TRC bidang"
            className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
          />
        </div>

        <div>
          <label htmlFor="bidang-photo-upload" className="block text-[11px] font-bold text-slate-700 mb-1">
            Foto Bukti Penanganan (Opsional)
          </label>
          <div className="flex items-center gap-2">
            <label
              htmlFor="bidang-photo-upload"
              className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs text-slate-700 cursor-pointer truncate"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#0F4C81] shrink-0" />
              <span className="truncate">{photoDraft ? photoDraft.fileName : 'Pilih gambar bukti...'}</span>
            </label>
            <input
              id="bidang-photo-upload"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            {photoDraft && (
              <button
                type="button"
                onClick={() => setDraftPhotoById((prev) => ({ ...prev, [ticket.id]: null }))}
                className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                title="Hapus Foto"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {uploadError && <p className="text-[10px] text-rose-600 mt-1">{uploadError}</p>}
        </div>
      </div>

      {photoDraft && (
        <div className="relative w-40 h-24 rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
          <img src={photoDraft.preview} alt="Preview bukti" className="w-full h-full object-cover" />
        </div>
      )}

      <div>
        <label htmlFor="bidang-catatan" className="block text-[11px] font-bold text-slate-700 mb-1">
          Jawaban Resmi / Catatan Tindak Lanjut Bidang
        </label>
        <textarea
          id="bidang-catatan"
          rows={3}
          value={catatan}
          onChange={(e) => setDraftCatatanById((prev) => ({ ...prev, [ticket.id]: e.target.value }))}
          placeholder="Tuliskan hasil survei lapangan, jadwal perbaikan, atau jawaban resmi untuk warga..."
          className="w-full p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
        />
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
        <input
          type="checkbox"
          checked={notifyCitizen}
          onChange={(e) => setNotifyCitizen(e.target.checked)}
          className="rounded border-slate-300"
        />
        <span>Kirim jawaban &amp; notifikasi status otomatis ke WhatsApp pelapor</span>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={isUpdating}
          onClick={() => handleAction('DIPROSES')}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
        >
          {isUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
          <span>Proses Lapangan</span>
        </button>

        <button
          type="button"
          disabled={isUpdating}
          onClick={() => handleAction('SELESAI')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2E7D32] hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Jawab &amp; Selesaikan</span>
        </button>

        <button
          type="button"
          disabled={isUpdating}
          onClick={() => handleAction('DITOLAK')}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 text-rose-700 text-xs font-bold cursor-pointer"
        >
          <XCircle className="w-3.5 h-3.5" />
          <span>Tolak</span>
        </button>

        <button
          type="button"
          disabled={isUpdating}
          onClick={() => onForwardWa(ticket.id, catatan.trim() || undefined)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-semibold cursor-pointer ml-auto"
        >
          <Send className="w-3.5 h-3.5 text-[#0F4C81]" />
          <span>Teruskan ke WA Tim</span>
        </button>
      </div>
    </div>
  );
}
