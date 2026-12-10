'use client';

import React, { useState } from 'react';
import {
  Save,
  Clock,
  BookOpen,
  MessageSquare,
  CheckCircle2,
  XCircle,
  ArrowRightLeft,
} from 'lucide-react';
import type { BidangPUPR, BidangWorkspaceData, BidangSettingsUpdatePayload } from '@/domain/models';
import { BIDANG_META_MAP } from '@/constants/bidangCatalog';

interface BidangSecondaryTabsProps {
  activeTab: 'disposisi' | 'layanan' | 'direktori';
  workspace: BidangWorkspaceData;
  isUpdating: boolean;
  onSaveSettings: (payload: BidangSettingsUpdatePayload) => Promise<boolean>;
  onSwitchBidang: (bidang: BidangPUPR) => void;
}

export function BidangSecondaryTabs({
  activeTab,
  workspace,
  isUpdating,
  onSaveSettings,
  onSwitchBidang,
}: BidangSecondaryTabsProps) {
  const [namaPejabat, setNamaPejabat] = useState(workspace.contact.namaPejabat || '');
  const [jabatan, setJabatan] = useState(workspace.contact.jabatan || '');
  const [nomorWa, setNomorWa] = useState(workspace.contact.nomorWa || '');
  const [isActive, setIsActive] = useState(workspace.contact.isActive);
  const [autoForwardPengaduan, setAutoForwardPengaduan] = useState(workspace.contact.autoForwardPengaduan);
  const [autoForwardPermohonan, setAutoForwardPermohonan] = useState(workspace.contact.autoForwardPermohonan);
  const [forwardEmergencyOnly, setForwardEmergencyOnly] = useState(workspace.contact.forwardEmergencyOnly);

  if (activeTab === 'disposisi') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 glass-card p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Profil PIC &amp; Disposisi WhatsApp Unit</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tersinkronisasi dengan pengaturan Nomor WA 7 Bidang &amp; Disposisi.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Akun Login Terdaftar</label>
              <input
                type="text"
                disabled
                value={workspace.akunEmail}
                className="w-full px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Nama Pejabat / PIC</label>
              <input
                type="text"
                value={namaPejabat}
                onChange={(e) => setNamaPejabat(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Jabatan / Peran</label>
              <input
                type="text"
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Nomor WA Disposisi (628...)</label>
              <input
                type="text"
                value={nomorWa}
                onChange={(e) => setNomorWa(e.target.value.replace(/\D/g, ''))}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-900 font-mono focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>

            <div className="space-y-2 pt-1">
              {[
                { label: 'Unit Bidang Aktif Menerima Disposisi', value: isActive, set: setIsActive },
                { label: 'Auto-Forward Pengaduan Warga', value: autoForwardPengaduan, set: setAutoForwardPengaduan },
                { label: 'Auto-Forward Permohonan Layanan', value: autoForwardPermohonan, set: setAutoForwardPermohonan },
                { label: 'Hanya Teruskan Kasus Darurat (KRITIS)', value: forwardEmergencyOnly, set: setForwardEmergencyOnly },
              ].map((opt) => (
                <label key={opt.label} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                  <span className="text-xs text-slate-700 font-medium">{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={opt.value}
                    onChange={(e) => opt.set(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                </label>
              ))}
            </div>

            <button
              type="button"
              disabled={isUpdating}
              onClick={() =>
                onSaveSettings({
                  bidang: workspace.bidang,
                  namaPejabat,
                  jabatan,
                  nomorWa,
                  isActive,
                  autoForwardPengaduan,
                  autoForwardPermohonan,
                  forwardEmergencyOnly,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isUpdating ? 'Menyimpan...' : 'Simpan Pengaturan Unit Bidang'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 glass-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0F4C81]" />
            Riwayat Disposisi WhatsApp ke Unit ({workspace.forwardHistory.length})
          </h3>
          {workspace.forwardHistory.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">Belum ada riwayat disposisi WA untuk bidang ini.</p>
          ) : (
            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1 custom-scrollbar">
              {workspace.forwardHistory.map((h) => (
                <div key={h.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-bold text-[#0F4C81]">{h.ticketNumber || h.type}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-medium">{h.prioritas}</span>
                    </div>
                    <span className={`text-[10px] font-bold flex items-center gap-1 ${h.status === 'SUCCESS' ? 'text-[#2E7D32]' : 'text-rose-600'}`}>
                      {h.status === 'SUCCESS' ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {h.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900">{h.judul}</p>
                  <p className="text-[10px] text-slate-500">
                    Pelapor: {h.pelaporName} • WA: +{h.targetNomorWa} ({h.targetName}) • {new Date(h.createdAt).toLocaleString('id-ID')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'layanan') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-4">
          <div className="glass-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#0F4C81]" />
              Katalog Layanan Resmi &amp; SLA ({workspace.layananCatalog.length})
            </h3>
            <div className="space-y-3">
              {workspace.layananCatalog.map((svc) => (
                <div key={svc.id} className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900">{svc.namaLayanan}</h4>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-blue-50 text-[#0F4C81] border border-blue-200 font-semibold">
                      SLA: {svc.estimasiSla}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{svc.deskripsi}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {svc.persyaratanUtama.map((reqItem) => (
                      <span key={reqItem} className="text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                        {reqItem}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-slate-500">
                    <span>Biaya: <strong className="text-slate-800">{svc.biaya}</strong></span>
                    <span>Kanal: <strong className="text-slate-800">{svc.kanalUtama}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {workspace.sopReferences.length > 0 && (
            <div className="glass-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Referensi SOP &amp; Knowledge Base</h3>
              <div className="space-y-2">
                {workspace.sopReferences.map((sop) => (
                  <div key={sop.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <p className="text-xs font-bold text-slate-900">{sop.title}</p>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{sop.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 glass-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#0F4C81]" />
            Interaksi Omnichannel Masuk ({workspace.omnichannelConversations.length})
          </h3>
          {workspace.omnichannelConversations.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">Belum ada interaksi omnichannel untuk bidang ini.</p>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1 custom-scrollbar">
              {workspace.omnichannelConversations.map((conv) => (
                <div key={conv.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-[#0F4C81]">
                      {conv.channelType}
                    </span>
                    <span className="text-[10px] text-slate-500">{conv.priority} • {conv.status}</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900">{conv.title}</p>
                  <p className="text-[10px] text-slate-500">
                    {conv.author.name} • {conv.location?.kecamatan || 'Kab. Garut'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card overflow-hidden">
      <div className="p-4 border-b border-slate-200">
        <h3 className="text-sm font-bold text-slate-900">Direktori Akun Resmi 7 Bidang Dinas PUPR Garut</h3>
        <p className="text-xs text-slate-500">
          Daftar unit kerja, akun login terdaftar, PIC pejabat, dan nomor WhatsApp disposisi resmi.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
              <th className="py-3 px-4">Bidang</th>
              <th className="py-3 px-4">Akun Login</th>
              <th className="py-3 px-4">PIC Pejabat</th>
              <th className="py-3 px-4">Nomor WA</th>
              <th className="py-3 px-3 text-center">Status</th>
              <th className="py-3 px-3 text-center">Disposisi</th>
              {workspace.canSwitchBidang && <th className="py-3 px-4 text-right">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {workspace.directory7Bidang.map((dir) => {
              const bMeta = BIDANG_META_MAP[dir.bidang];
              const isCurrent = dir.bidang === workspace.bidang;
              return (
                <tr key={dir.bidang} className={isCurrent ? 'bg-blue-50/50' : 'hover:bg-slate-50'}>
                  <td className="py-3 px-4 font-semibold text-slate-900">{bMeta.shortLabel}</td>
                  <td className="py-3 px-4 font-mono text-slate-700">{dir.email}</td>
                  <td className="py-3 px-4 text-slate-700">{dir.namaPejabat}</td>
                  <td className="py-3 px-4 font-mono text-slate-700">+{dir.nomorWa}</td>
                  <td className="py-3 px-3 text-center">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                        dir.isActive
                          ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {dir.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center font-mono text-slate-900 font-semibold">{dir.totalForwardedCount}</td>
                  {workspace.canSwitchBidang && (
                    <td className="py-3 px-4 text-right">
                      {isCurrent ? (
                        <span className="text-[10px] text-[#0F4C81] font-bold">Aktif dibuka</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSwitchBidang(dir.bidang)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-slate-100 border border-slate-200 text-[11px] text-slate-700 font-medium cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3 h-3" /> Buka
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
