'use client';

import React, { useState } from 'react';
import { Save, Loader2, CheckCircle2, XCircle, MapPin } from 'lucide-react';
import type { UptOwnSettingsUpdatePayload, UptWorkspaceData } from '@/domain/models';
import { cn } from '@/lib/utils';

interface UptSecondaryTabsProps {
  activeTab: 'disposisi' | 'direktori';
  workspace: UptWorkspaceData;
  isUpdating: boolean;
  onSaveSettings: (payload: UptOwnSettingsUpdatePayload) => Promise<boolean>;
  onSwitchUpt: (uptId: string) => void;
}

export function UptSecondaryTabs({
  activeTab,
  workspace,
  isUpdating,
  onSaveSettings,
  onSwitchUpt,
}: UptSecondaryTabsProps) {
  const [namaPejabat, setNamaPejabat] = useState(workspace.contact.namaPejabat || '');
  const [jabatan, setJabatan] = useState(workspace.contact.jabatan || '');
  const [nomorWa, setNomorWa] = useState(workspace.contact.nomorWa || '');
  const [isActive, setIsActive] = useState(workspace.contact.isActive);
  const [searchUpt, setSearchUpt] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      uptId: workspace.uptId,
      isActive,
      namaPejabat,
      jabatan,
      nomorWa,
    });
  };

  if (activeTab === 'disposisi') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 glass-card p-5 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-sm font-bold text-slate-900">Profil &amp; Kesiapan WA PIC UPT</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Nomor WhatsApp penerima otomatis disposisi pengaduan Bina Marga, SDA &amp; AMPL untuk Kec. {workspace.kecamatan}.
            </p>
          </div>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-xs font-semibold text-slate-700">Status Siaga Penerima WA</span>
              <button
                type="button"
                onClick={() => setIsActive((v) => !v)}
                className={cn(
                  'px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors',
                  isActive
                    ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                    : 'bg-slate-200 text-slate-600 border-slate-300'
                )}
              >
                {isActive ? 'Aktif Siaga' : 'Nonaktif'}
              </button>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-500 uppercase">Nama PIC UPT</label>
              <input
                type="text"
                value={namaPejabat}
                onChange={(e) => setNamaPejabat(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-500 uppercase">Jabatan</label>
              <input
                type="text"
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-500 uppercase">Nomor WhatsApp PIC UPT</label>
              <input
                type="text"
                value={nomorWa}
                onChange={(e) => setNomorWa(e.target.value)}
                placeholder="628..."
                className="w-full mt-1 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>
            <button
              type="submit"
              disabled={isUpdating}
              className="w-full py-2.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Simpan Profil UPT</span>
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 glass-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Disposisi WA Kec. {workspace.kecamatan} ({workspace.forwardHistory.length})
            </h3>
            <span className="text-[11px] text-slate-500">Auto-Forward Bina Marga, SDA &amp; AMPL</span>
          </div>
          {workspace.forwardHistory.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              Belum ada riwayat disposisi WhatsApp otomatis untuk {workspace.namaUpt}.
            </p>
          ) : (
            <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
              {workspace.forwardHistory.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono text-[#0F4C81] font-bold">
                        {h.ticketNumber || '-'}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-[#0F4C81] border border-blue-200 font-semibold">
                        {h.bidang}
                      </span>
                      {h.status === 'SUCCESS' ? (
                        <span className="text-[10px] text-[#2E7D32] font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Terkirim
                        </span>
                      ) : (
                        <span className="text-[10px] text-rose-600 font-semibold flex items-center gap-1">
                          <XCircle className="w-3 h-3" /> Gagal
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-800 mt-1 line-clamp-1 font-medium">{h.judul}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Pelapor: {h.pelaporName} • WA Tujuan: +{h.targetNomorWa}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-500 shrink-0 font-mono">
                    {new Date(h.createdAt).toLocaleDateString('id-ID')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const filteredDirectory = workspace.directoryAllUpt.filter((u) => {
    const q = searchUpt.trim().toLowerCase();
    if (!q) return true;
    return (
      u.kecamatan.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.namaPejabat.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className="text-xs text-slate-600 font-medium">
          Daftar Resmi Akun Portal Dashboard 42 UPT Kecamatan Kab. Garut
        </span>
        <input
          type="text"
          value={searchUpt}
          onChange={(e) => setSearchUpt(e.target.value)}
          placeholder="Cari nama kecamatan atau email UPT..."
          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#0F4C81]"
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filteredDirectory.map((acc) => {
          const isCurrent = acc.uptId === workspace.uptId;
          return (
            <div
              key={acc.uptId}
              className={cn(
                'glass-card p-4 space-y-2',
                isCurrent ? 'border-[#0F4C81] bg-blue-50/40' : ''
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0F4C81]" />
                  <span>{acc.namaUpt}</span>
                </h4>
                <span
                  className={cn(
                    'text-[10px] px-2 py-0.5 rounded-full font-semibold border',
                    acc.isActive
                      ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  )}
                >
                  {acc.isActive ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 space-y-0.5">
                <p>
                  Email Akun: <span className="font-mono text-[#0F4C81]">{acc.email}</span>
                </p>
                <p>
                  PIC: <span className="text-slate-900 font-medium">{acc.namaPejabat}</span>
                </p>
                <p>
                  WhatsApp:{' '}
                  <span className="font-mono text-slate-800">
                    {acc.nomorWa ? `+${acc.nomorWa}` : 'Belum diisi'}
                  </span>
                </p>
              </div>
              {workspace.canSwitchUpt && !isCurrent && (
                <button
                  type="button"
                  onClick={() => onSwitchUpt(acc.uptId)}
                  className="w-full py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-[#0F4C81] cursor-pointer"
                >
                  Buka Portal UPT Kec. {acc.kecamatan}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
