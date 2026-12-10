'use client';

import React, { useState, useMemo } from 'react';
import {
  Send,
  Loader2,
  Image as ImageIcon,
  X,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { FOLLOW_UP_STAGE_OPTIONS } from '@/constants/followUpFormat';
import type {
  ComplaintAttachment,
  ComplaintTicket,
  UptFieldReportSubmitPayload,
  UptFollowUpStage,
} from '@/domain/models';
import { cn } from '@/lib/utils';

interface UptFieldReportFormProps {
  uptId: string;
  kecamatan: string;
  defaultStaffName: string;
  complaints: ComplaintTicket[];
  isSubmitting: boolean;
  onSelectTicket?: (ticket: ComplaintTicket | null) => void;
  onSubmit: (payload: UptFieldReportSubmitPayload) => Promise<boolean>;
}

export function UptFieldReportForm({
  uptId,
  kecamatan,
  defaultStaffName,
  complaints,
  isSubmitting,
  onSelectTicket,
  onSubmit,
}: UptFieldReportFormProps) {
  const orderedTickets = useMemo(() => {
    const priorityRank = (st: string) => (st === 'PENDING' ? 0 : st === 'DIPROSES' ? 1 : 2);
    return [...complaints].sort((a, b) => priorityRank(a.status) - priorityRank(b.status));
  }, [complaints]);

  const [selectedTicketId, setSelectedTicketId] = useState<string>(orderedTickets[0]?.id || '');
  const [tahap, setTahap] = useState<UptFollowUpStage>('PENGERJAAN');
  const [progresPersen, setProgresPersen] = useState<number>(50);
  const [namaPetugas, setNamaPetugas] = useState<string>(defaultStaffName);
  const [customLokasi, setCustomLokasi] = useState<string>('');
  const [uraianTindakan, setUraianTindakan] = useState<string>('');
  const [kendala, setKendala] = useState<string>('');
  const [photoDraft, setPhotoDraft] = useState<{
    preview: string;
    fileName: string;
    mimetype: string;
  } | null>(null);
  const [forwardToBidang, setForwardToBidang] = useState<boolean>(true);
  const [forwardToPelapor, setForwardToPelapor] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);

  const selectedTicket = useMemo(
    () => orderedTickets.find((t) => t.id === selectedTicketId) || orderedTickets[0] || null,
    [orderedTickets, selectedTicketId]
  );

  const effectiveLokasi = customLokasi || selectedTicket?.lokasi || `Kec. ${kecamatan}`;

  const handleTicketChange = (nextId: string) => {
    setSelectedTicketId(nextId);
    setCustomLokasi('');
    const found = orderedTickets.find((t) => t.id === nextId) || null;
    onSelectTicket?.(found);
  };

  const handleStageSelect = (nextStage: UptFollowUpStage) => {
    setTahap(nextStage);
    const meta = FOLLOW_UP_STAGE_OPTIONS.find((s) => s.value === nextStage);
    if (meta) {
      setProgresPersen(meta.defaultProgress);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setFormError('Ukuran foto dokumentasi maksimal 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        setPhotoDraft({
          preview: result,
          fileName: file.name,
          mimetype: file.type || 'image/jpeg',
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!selectedTicket) {
      setFormError('Belum ada tiket pengaduan di wilayah kecamatan ini untuk dilaporkan.');
      return;
    }
    if (!uraianTindakan.trim()) {
      setFormError('Uraian tindakan atau pengerjaan lapangan wajib diisi.');
      return;
    }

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

    const ok = await onSubmit({
      uptId,
      ticketId: selectedTicket.id,
      tahap,
      progresPersen: tahap === 'SELESAI' ? 100 : progresPersen,
      namaPetugas: namaPetugas.trim() || defaultStaffName,
      lokasi: effectiveLokasi.trim(),
      uraianTindakan: uraianTindakan.trim(),
      kendala: kendala.trim() || undefined,
      buktiLampiran: attachments.length > 0 ? attachments : undefined,
      forwardToBidang,
      forwardToPelapor,
    });

    if (ok) {
      setUraianTindakan('');
      setKendala('');
      setPhotoDraft(null);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="glass-card p-5 space-y-4">
      <div className="border-b border-slate-200 pb-3">
        <h2 className="text-sm font-bold text-slate-900">
          Form Pelaporan Pengerjaan &amp; Tindak Lanjut Lapangan
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Data dicatat ke GPS-CC lalu otomatis diteruskan ke WhatsApp PIC Bidang &amp; Pelapor.
        </p>
      </div>

      {orderedTickets.length === 0 ? (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Belum ada tiket pengaduan untuk Kec. {kecamatan}. Tiket baru dari WhatsApp warga akan muncul otomatis di daftar ini.
          </span>
        </div>
      ) : (
        <>
          <div>
            <label htmlFor="upt-ticket-select" className="block text-[11px] font-bold text-slate-700 mb-1">
              Pilih Tiket Pengaduan Wilayah Kec. {kecamatan}
            </label>
            <select
              id="upt-ticket-select"
              value={selectedTicket?.id || ''}
              onChange={(e) => handleTicketChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 font-medium focus:outline-none focus:bg-white focus:border-[#0F4C81]"
            >
              {orderedTickets.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.nomorTiket}] ({t.status}) {t.judul} — {t.pelapor}
                </option>
              ))}
            </select>
            {selectedTicket && (
              <p className="text-[11px] text-slate-500 mt-1">
                Bidang: <strong className="text-slate-700">{selectedTicket.bidangLabel || selectedTicket.bidang}</strong> • Pelapor:{' '}
                <strong className="text-slate-700">{selectedTicket.pelapor}</strong> ({selectedTicket.nomorKontak || '-'})
              </p>
            )}
          </div>

          <div>
            <span className="block text-[11px] font-bold text-slate-700 mb-1.5">
              Tahap Tindak Lanjut Lapangan
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FOLLOW_UP_STAGE_OPTIONS.map((opt) => {
                const active = tahap === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleStageSelect(opt.value)}
                    className={cn(
                      'p-2.5 rounded-xl border text-left transition-all cursor-pointer',
                      active
                        ? 'border-[#0F4C81] bg-blue-50/80 ring-1 ring-[#0F4C81]'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    )}
                  >
                    <div className="text-xs font-bold text-slate-900">{opt.label}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">{opt.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="upt-progress-range" className="block text-[11px] font-bold text-slate-700 mb-1">
                Progres Fisik ({tahap === 'SELESAI' ? 100 : progresPersen}%)
              </label>
              <input
                id="upt-progress-range"
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={tahap === 'SELESAI'}
                value={tahap === 'SELESAI' ? 100 : progresPersen}
                onChange={(e) => setProgresPersen(Number(e.target.value))}
                className="w-full accent-[#0F4C81] cursor-pointer mt-2"
              />
            </div>

            <div>
              <label htmlFor="upt-staff-name" className="block text-[11px] font-bold text-slate-700 mb-1">
                Petugas / Tim Lapangan
              </label>
              <input
                id="upt-staff-name"
                type="text"
                value={namaPetugas}
                onChange={(e) => setNamaPetugas(e.target.value)}
                placeholder="Nama petugas UPT"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label htmlFor="upt-location-input" className="block text-[11px] font-bold text-slate-700 mb-1">
                Lokasi Pengerjaan
              </label>
              <input
                id="upt-location-input"
                type="text"
                value={effectiveLokasi}
                onChange={(e) => setCustomLokasi(e.target.value)}
                placeholder="Lokasi detail di lapangan"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="upt-action-desc" className="block text-[11px] font-bold text-slate-700 mb-1">
              Uraian Pengerjaan / Hasil Survei Lapangan *
            </label>
            <textarea
              id="upt-action-desc"
              rows={3}
              required
              value={uraianTindakan}
              onChange={(e) => setUraianTindakan(e.target.value)}
              placeholder="Contoh: Tim UPT telah melakukan penambalan aspal sepanjang 15 meter dan pembersihan bahu jalan..."
              className="w-full p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="upt-kendala-input" className="block text-[11px] font-bold text-slate-700 mb-1">
                Kendala / Kebutuhan Dukungan Bidang (Opsional)
              </label>
              <input
                id="upt-kendala-input"
                type="text"
                value={kendala}
                onChange={(e) => setKendala(e.target.value)}
                placeholder="Misal: Butuh alat berat / material aspal dari Bidang"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label htmlFor="upt-photo-input" className="block text-[11px] font-bold text-slate-700 mb-1">
                Foto Dokumentasi Lapangan (Maks. 4 MB)
              </label>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="upt-photo-input"
                  className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs text-slate-700 cursor-pointer truncate"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#0F4C81] shrink-0" />
                  <span className="truncate">{photoDraft ? photoDraft.fileName : 'Unggah foto progres/hasil...'}</span>
                </label>
                <input
                  id="upt-photo-input"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {photoDraft && (
                  <button
                    type="button"
                    onClick={() => setPhotoDraft(null)}
                    aria-label="Hapus foto"
                    className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {photoDraft && (
            <div className="relative w-44 h-28 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <img src={photoDraft.preview} alt="Preview dokumentasi lapangan" className="w-full h-full object-cover" />
            </div>
          )}

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={forwardToBidang}
                onChange={(e) => setForwardToBidang(e.target.checked)}
                className="rounded border-slate-300 text-[#0F4C81]"
              />
              <span>Auto-Forward ke WA PIC Bidang Terkait</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={forwardToPelapor}
                onChange={(e) => setForwardToPelapor(e.target.checked)}
                className="rounded border-slate-300 text-[#0F4C81]"
              />
              <span>Auto-Forward ke WA Pelapor / Pengadu</span>
            </label>
          </div>

          {formError && (
            <p className="text-xs text-rose-600 font-medium flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{formError}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{isSubmitting ? 'Mencatat & Meneruskan...' : 'Catat ke GPS-CC & Teruskan via WA'}</span>
          </button>

          <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D32] shrink-0" />
            <span>Status tiket pengaduan di Portal Bidang &amp; Command Center ikut terbarui otomatis.</span>
          </p>
        </>
      )}
    </form>
  );
}
