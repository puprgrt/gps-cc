'use client';

import React, { useState } from 'react';
import { X, Loader2, MessageSquare, Send } from 'lucide-react';
import type { ComplaintTicket, ComplaintStatus } from '@/domain/models';
import { AnimatedDialog } from '@/components/ui/animated-dialog';

interface UpdateStatusModalProps {
  isOpen: boolean;
  ticket: ComplaintTicket | null;
  targetStatus: ComplaintStatus;
  isUpdating: boolean;
  onClose: () => void;
  onSubmit: (catatan: string, notifyCitizen: boolean) => Promise<void>;
}

const PRESET_NOTES: Record<ComplaintStatus, string[]> = {
  DIPROSES: [
    'Tim Reaksi Cepat (TRC) telah ditugaskan dan meluncur ke lokasi penanganan.',
    'Pemeriksaan dan survei lapangan awal sedang dilakukan oleh tim teknis.',
    'Koordinasi dengan pihak UPT dan pemangku wilayah setempat telah dimulai.',
  ],
  SELESAI: [
    'Penanganan dan perbaikan infrastruktur telah selesai 100% di lokasi.',
    'Pembersihan saluran dan pengerukan endapan lumpur telah tuntas dilaksanakan.',
    'Pemasangan rambu pengaman dan perbaikan darurat telah selesai dikerjakan.',
  ],
  DITOLAK: [
    'Lokasi bukan merupakan kewenangan Dinas PUPR Garut (jalan nasional/provinsi/swasta).',
    'Data lokasi atau rincian pengaduan tidak valid setelah dilakukan verifikasi.',
    'Laporan terduplikasi dengan pengaduan warga yang sudah ditangani sebelumnya.',
  ],
  PENDING: ['Menunggu verifikasi lebih lanjut dari supervisor bidang.'],
};

export function UpdateStatusModal({
  isOpen,
  ticket,
  targetStatus,
  isUpdating,
  onClose,
  onSubmit,
}: UpdateStatusModalProps) {
  const [catatan, setCatatan] = useState('');
  const [notifyCitizen, setNotifyCitizen] = useState(true);

  const presets = PRESET_NOTES[targetStatus] || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit(catatan.trim(), notifyCitizen);
  };

  const badgeColor =
    targetStatus === 'DIPROSES'
      ? 'bg-sky-50 text-sky-700 border-sky-200'
      : targetStatus === 'SELESAI'
        ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
        : 'bg-rose-50 text-rose-700 border-rose-200';

  return (
    <AnimatedDialog
      open={Boolean(isOpen && ticket)}
      onClose={isUpdating ? undefined : onClose}
      closeOnBackdrop={!isUpdating}
      closeOnEscape={!isUpdating}
      ariaLabel="Perbarui Status Penanganan Tiket"
      zIndexClass="z-50"
      panelClassName="my-auto w-full max-w-lg"
    >
      {ticket && (
      <div className="bg-white w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xl relative">
        <button
          type="button"
          onClick={onClose}
          disabled={isUpdating}
          aria-label="Tutup modal"
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-mono text-[#0F4C81] font-bold">{ticket.nomorTiket}</span>
          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${badgeColor}`}>
            Status Baru: {targetStatus}
          </span>
        </div>

        <h2 className="text-base font-bold text-slate-900 mb-1">Perbarui Status Penanganan Tiket</h2>
        <p className="text-xs text-slate-500 mb-4 truncate">{ticket.judul}</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Catatan Tindak Lanjut Petugas
            </label>
            <textarea
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Tuliskan keterangan tindakan penanganan di lapangan..."
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-900 placeholder:text-slate-500 outline-none focus:bg-white focus:border-[#0F4C81] resize-none"
            />

            {presets.length > 0 && (
              <div className="mt-2 space-y-1">
                <span className="text-[10px] text-slate-500 font-semibold">Saran Cepat:</span>
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((p, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setCatatan(p)}
                      className="text-[10px] text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md px-2 py-1 text-left transition-colors cursor-pointer"
                    >
                      {p.slice(0, 48)}...
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {ticket.nomorKontak && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyCitizen}
                onChange={(e) => setNotifyCitizen(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 cursor-pointer"
              />
              <div className="flex flex-col text-xs">
                <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#2E7D32]" />
                  Kirim Notifikasi Otomatis ke WhatsApp Pelapor
                </span>
                <span className="text-[11px] text-slate-600 mt-0.5">
                  Kirim status terbaru ke <strong>{ticket.nomorKontak}</strong> ({ticket.pelapor}).
                </span>
              </div>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isUpdating}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 font-semibold rounded-lg transition-all active:scale-95 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isUpdating}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-all active:scale-95 cursor-pointer"
            >
              {isUpdating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Menyimpan...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" /> Simpan &amp; Perbarui
                </>
              )}
            </button>
          </div>
        </form>
      </div>
      )}
    </AnimatedDialog>
  );
}
