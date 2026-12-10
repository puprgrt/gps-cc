'use client';

import React, { useState, useMemo } from 'react';
import { Send, AlertTriangle, CheckCircle2, Clock, MessageSquare } from 'lucide-react';
import type {
  ComplaintTicket,
  PimpinanInstructionPayload,
  ForwardHistoryItem,
  PimpinanMode,
} from '@/domain/models';
import { cn } from '@/lib/utils';

interface PimpinanEscalationPanelProps {
  mode: PimpinanMode;
  escalations: ComplaintTicket[];
  recentDispositions: ForwardHistoryItem[];
  isSubmitting: boolean;
  onSubmitInstruction: (payload: PimpinanInstructionPayload) => Promise<boolean>;
}

export function PimpinanEscalationPanel({
  mode,
  escalations,
  recentDispositions,
  isSubmitting,
  onSubmitInstruction,
}: PimpinanEscalationPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(escalations[0]?.id || null);
  const [arahan, setArahan] = useState('');
  const [targetStatus, setTargetStatus] = useState<'DIPROSES' | 'SELESAI' | 'PENDING'>('DIPROSES');
  const [dispatchToWa, setDispatchToWa] = useState(true);

  const selectedTicket = useMemo(() => {
    return escalations.find((e) => e.id === selectedId) || escalations[0] || null;
  }, [escalations, selectedId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !arahan.trim()) return;

    const ok = await onSubmitInstruction({
      ticketId: selectedTicket.id,
      arahanPimpinan: arahan.trim(),
      targetStatus,
      dispatchToWaBidang: dispatchToWa,
    });
    if (ok) {
      setArahan('');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Antrean Eskalasi & Arahan Pimpinan */}
      <div className="xl:col-span-8 glass-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              {mode === 'KEPALA_DINAS'
                ? 'Eskalasi Kasus Prioritas & Disposisi Kepala Dinas'
                : 'Monitoring Kasus Aktif & Arahan Sekretaris Dinas'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih laporan aktif untuk memberikan arahan resmi ke tim bidang terkait.
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
            {escalations.length} Kasus Terbuka
          </span>
        </div>

        {escalations.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500 space-y-2">
            <CheckCircle2 className="w-6 h-6 text-[#2E7D32] mx-auto" />
            <p>Seluruh laporan prioritas sudah selesai ditangani.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 space-y-2 max-h-[400px] overflow-y-auto pr-1 custom-scrollbar">
              {escalations.map((t) => {
                const active = selectedTicket?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={cn(
                      'w-full text-left p-3 rounded-lg border transition-all cursor-pointer space-y-1',
                      active
                        ? 'bg-blue-50/70 border-[#0F4C81]'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-[#0F4C81]">{t.nomorTiket}</span>
                      <span
                        className={cn(
                          'text-[9px] px-1.5 py-0.5 rounded border font-semibold',
                          t.prioritas === 'KRITIS'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : t.prioritas === 'TINGGI'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                        )}
                      >
                        {t.prioritas}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 line-clamp-2">{t.judul}</p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {t.bidangLabel || t.bidang} • {t.lokasi}
                    </p>
                  </button>
                );
              })}
            </div>

            {selectedTicket && (
              <form onSubmit={handleSubmit} className="lg:col-span-6 p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <span className="text-[10px] font-mono text-[#0F4C81] font-bold">{selectedTicket.nomorTiket}</span>
                  <h3 className="text-sm font-bold text-slate-900 mt-0.5">{selectedTicket.judul}</h3>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Bidang: <strong className="text-slate-800">{selectedTicket.bidangLabel || selectedTicket.bidang}</strong> • {selectedTicket.lokasi}
                  </p>
                </div>

                {selectedTicket.catatanPetugas && (
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700 whitespace-pre-wrap max-h-24 overflow-y-auto custom-scrollbar">
                    {selectedTicket.catatanPetugas}
                  </div>
                )}

                <div>
                  <label htmlFor="pimpinan-arahan" className="block text-[11px] font-bold text-slate-700 mb-1">
                    Arahan / Instruksi Pimpinan
                  </label>
                  <textarea
                    id="pimpinan-arahan"
                    rows={3}
                    value={arahan}
                    onChange={(e) => setArahan(e.target.value)}
                    placeholder="Contoh: Segera turunkan tim TRC lapangan hari ini dan laporkan hasilnya..."
                    className="w-full p-2.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <select
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value as 'DIPROSES' | 'SELESAI' | 'PENDING')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 font-medium"
                  >
                    <option value="DIPROSES">Status: DIPROSES</option>
                    <option value="PENDING">Status: PENDING</option>
                    <option value="SELESAI">Status: SELESAI</option>
                  </select>

                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dispatchToWa}
                      onChange={(e) => setDispatchToWa(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Teruskan ke WA PIC Bidang</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || !arahan.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Mengirim Arahan...' : 'Kirim Arahan Pimpinan'}</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Log Disposisi WA Lintas 7 Bidang */}
      <div className="xl:col-span-4 glass-card p-5 space-y-3">
        <div>
          <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <MessageSquare className="w-3.5 h-3.5 text-[#0F4C81]" />
            Log Disposisi WA Lintas Bidang
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">Riwayat penerusan laporan ke 7 unit kerja.</p>
        </div>

        {recentDispositions.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">Belum ada riwayat disposisi.</p>
        ) : (
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1 custom-scrollbar">
            {recentDispositions.map((d) => (
              <div key={d.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-mono font-bold text-[#0F4C81]">{d.ticketNumber || d.bidang}</span>
                  <span className="text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(d.createdAt).toLocaleDateString('id-ID')}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-900 line-clamp-1">{d.judul}</p>
                <p className="text-[10px] text-slate-500">
                  {d.bidang} → {d.targetName} ({d.status})
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
