'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Save,
  RefreshCw,
  Search,
  Send,
  CheckCircle2,
  AlertTriangle,
  ToggleLeft,
  ToggleRight,
  ClipboardCheck,
} from 'lucide-react';
import { WhatsAppService } from '@/services/whatsappService';
import { UPT_KECAMATAN_LIST } from '@/constants/uptCatalog';
import type { BidangPUPR } from '@/domain/aiRouting';
import type { UptForwardingSettings, UptWhatsAppContact } from '@/domain/upt';

const SELECTABLE_BIDANGS: { id: BidangPUPR; label: string }[] = [
  { id: 'BINA_MARGA', label: 'Bina Marga' },
  { id: 'SDA', label: 'SDA' },
  { id: 'AMPL', label: 'AMPL' },
  { id: 'BANGUNAN_GEDUNG', label: 'Bangunan' },
  { id: 'PENATAAN_RUANG', label: 'Tata Ruang' },
];

export function UptForwardingSubTab() {
  const [settings, setSettings] = useState<UptForwardingSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [testingUptId, setTestingUptId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyConfigured, setOnlyConfigured] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const loadData = async () => {
    setIsLoading(true);
    const res = await WhatsAppService.getUptContacts();
    if (res.success && res.data) {
      setSettings(res.data);
    } else {
      setFeedback({ type: 'error', message: res.error || 'Gagal memuat data UPT Kecamatan.' });
    }
    setIsLoading(false);
  };

  useEffect(() => {
    let active = true;
    WhatsAppService.getUptContacts().then((res) => {
      if (!active) return;
      if (res.success && res.data) {
        setSettings(res.data);
      } else {
        setFeedback({ type: 'error', message: res.error || 'Gagal memuat data UPT Kecamatan.' });
      }
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    setIsSaving(true);
    setFeedback(null);
    const res = await WhatsAppService.saveUptContacts(settings, 'Admin Command Center');
    if (res.success && res.data) {
      setSettings(res.data);
      setFeedback({
        type: 'success',
        message: res.message || 'Pengaturan nomor WhatsApp 42 UPT Kecamatan berhasil disimpan.',
      });
    } else {
      setFeedback({
        type: 'error',
        message: res.error || 'Gagal menyimpan pengaturan WA UPT.',
      });
    }
    setIsSaving(false);
  };

  const updateContact = (uptId: string, patch: Partial<UptWhatsAppContact>) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const existing = prev.contacts[uptId];
      if (!existing) return prev;
      return {
        ...prev,
        contacts: {
          ...prev.contacts,
          [uptId]: { ...existing, ...patch },
        },
      };
    });
  };

  const toggleContactBidang = (uptId: string, bidang: BidangPUPR) => {
    if (!settings) return;
    const current = settings.contacts[uptId]?.autoForwardBidangs || [];
    const next = current.includes(bidang)
      ? current.filter((b) => b !== bidang)
      : [...current, bidang];
    updateContact(uptId, { autoForwardBidangs: next });
  };

  const handleTestSend = async (contact: UptWhatsAppContact) => {
    if (!contact.nomorWa.trim()) {
      setFeedback({
        type: 'error',
        message: `Isi nomor WhatsApp PIC ${contact.namaUpt} terlebih dahulu sebelum uji kirim.`,
      });
      return;
    }
    setTestingUptId(contact.uptId);
    setFeedback(null);
    const res = await WhatsAppService.testForwardToUpt({
      targetUptId: contact.uptId,
      targetUptNomorWa: contact.nomorWa,
      kecamatan: contact.kecamatan,
      bidang: contact.autoForwardBidangs[0] || 'BINA_MARGA',
    });
    if (res.success) {
      setFeedback({
        type: 'success',
        message: `Pesan uji coba terkirim ke WA PIC ${contact.namaUpt} (+${contact.nomorWa}).`,
      });
    } else {
      setFeedback({
        type: 'error',
        message: res.error || `Gagal mengirim pesan uji coba ke ${contact.namaUpt}.`,
      });
    }
    setTestingUptId(null);
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
        Memuat pengaturan 42 UPT PUPR Kecamatan Kabupaten Garut...
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="bg-rose-50 rounded-2xl border border-rose-200 p-6 text-xs text-rose-700 flex items-center justify-between">
        <span>{feedback?.message || 'Data UPT Kecamatan belum tersedia.'}</span>
        <button
          type="button"
          onClick={() => void loadData()}
          className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold cursor-pointer"
        >
          Muat Ulang
        </button>
      </div>
    );
  }

  const orderedContacts = UPT_KECAMATAN_LIST.map((m) => settings.contacts[m.uptId]).filter(Boolean);
  const configuredCount = orderedContacts.filter((c) => c.nomorWa.replace(/\D/g, '').length >= 9).length;
  const filteredContacts = orderedContacts.filter((c) => {
    if (onlyConfigured && c.nomorWa.replace(/\D/g, '').length < 9) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.kecamatan.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.namaPejabat.toLowerCase().includes(q) ||
      c.nomorWa.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#0F4C81]" />
              <span>Pengaturan Nomor WA &amp; Akun 42 UPT PUPR Kecamatan</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Setiap pengaduan Bina Marga, SDA, dan AMPL di suatu kecamatan otomatis diteruskan ke PIC UPT Kecamatan terkait selain ke PIC Bidang ({configuredCount}/42 nomor terisi).
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Link
              href="/upt/pelaporan"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-[#2E7D32]"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Pelaporan &amp; Format Baku</span>
            </Link>

            <button
              type="button"
              onClick={() => setSettings({ ...settings, isEnabled: !settings.isEnabled })}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              {settings.isEnabled ? (
                <ToggleRight className="w-5 h-5 text-[#2E7D32]" />
              ) : (
                <ToggleLeft className="w-5 h-5 text-slate-400" />
              )}
              <span>Auto-Forward UPT {settings.isEnabled ? 'Aktif' : 'Nonaktif'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C81] hover:bg-[#0B3B65] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Pengaturan UPT'}</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#2E7D32] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kecamatan, email upt.@gps.cc, atau nomor WA..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyConfigured}
              onChange={(e) => setOnlyConfigured(e.target.checked)}
              className="rounded border-slate-300 text-[#0F4C81]"
            />
            <span>Hanya yang sudah ada nomor WA ({configuredCount})</span>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {filteredContacts.map((contact) => (
          <div
            key={contact.uptId}
            className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#0F4C81]">{contact.namaUpt}</span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                      contact.isActive
                        ? 'bg-emerald-50 text-[#2E7D32] border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {contact.isActive ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">{contact.email}</div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateContact(contact.uptId, { isActive: !contact.isActive })}
                  className="text-xs cursor-pointer"
                  title="Aktif/Nonaktifkan UPT ini"
                >
                  {contact.isActive ? (
                    <ToggleRight className="w-6 h-6 text-[#2E7D32]" />
                  ) : (
                    <ToggleLeft className="w-6 h-6 text-slate-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestSend(contact)}
                  disabled={testingUptId === contact.uptId}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-[#0F4C81] flex items-center gap-1 cursor-pointer"
                  title="Kirim pesan uji coba ke PIC UPT ini"
                >
                  <Send className="w-3 h-3" />
                  <span>{testingUptId === contact.uptId ? 'Mengirim...' : 'Uji WA'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Nomor WhatsApp PIC UPT
                </label>
                <input
                  type="text"
                  value={contact.nomorWa}
                  onChange={(e) => updateContact(contact.uptId, { nomorWa: e.target.value })}
                  placeholder="Contoh: 081234567890"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Email Akun Portal UPT
                </label>
                <input
                  type="email"
                  value={contact.email}
                  onChange={(e) => updateContact(contact.uptId, { email: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Nama PIC / Koordinator
                </label>
                <input
                  type="text"
                  value={contact.namaPejabat}
                  onChange={(e) => updateContact(contact.uptId, { namaPejabat: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Jabatan
                </label>
                <input
                  type="text"
                  value={contact.jabatan}
                  onChange={(e) => updateContact(contact.uptId, { jabatan: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
              <div className="flex items-center gap-1 flex-wrap">
                {SELECTABLE_BIDANGS.map((b) => {
                  const active = contact.autoForwardBidangs.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleContactBidang(contact.uptId, b.id)}
                      className={`text-[10px] px-2 py-0.5 rounded-md border font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-[10px] text-slate-500 font-mono">
                Terkirim: {contact.totalForwardedCount || 0}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
