'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calculator,
  PlusCircle,
  Clock,
  CheckCircle2,
  FileText,
  Lock,
  Unlock,
  ChevronRight,
  Search,
} from 'lucide-react';
import { PermohonanPenilaian } from '@/sipeka/types';
import { WorkflowStepper } from '@/components/sipeka/WorkflowStepper';
import { cn } from '@/lib/utils';

export default function SipekaDashboardPage() {
  const [permohonanList, setPermohonanList] = useState<PermohonanPenilaian[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    async function loadData() {
      try {
        const res = await fetch('/api/v1/sipeka/permohonan');
        const json = await res.json();
        if (json.success && json.data) {
          setPermohonanList(json.data);
        }
      } catch (err) {
        console.error('Gagal mengambil data permohonan SIPEKA:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  const filteredList = permohonanList.filter((p) => {
    const matchStatus = selectedStatus === 'ALL' || p.status === selectedStatus;
    const matchSearch =
      searchQuery === '' ||
      p.nomor_permohonan.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.bangunan?.nama_bangunan && p.bangunan.nama_bangunan.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchStatus && matchSearch;
  });

  const totalPermohonan = permohonanList.length;
  const dalamProses = permohonanList.filter((p) => p.status !== 'SELESAI' && p.status !== 'DRAFT').length;
  const menungguSkm = permohonanList.filter((p) => p.status === 'MENUNGGU_SKM').length;
  const selesaiArsip = permohonanList.filter((p) => p.status === 'SELESAI').length;

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto pb-10">
      {/* Header Kedinasan PUPR Garut */}
      <div className="glass-card p-6 border-t-4 border-t-[#0F4C81]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-[#0F4C81] border border-amber-200">
              <Building2 className="w-3.5 h-3.5 text-[#F4B400]" />
              <span>Bidang Bangunan Gedung • Dinas PUPR Kabupaten Garut</span>
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">
              SIPEKA — Sistem Penilaian Kerusakan Bangunan Gedung
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Platform SPBE penilaian kuantitatif 2-tahap standar KemenPUPR, validasi berjenjang, dan arsip Tanda Tangan Elektronik (TTE).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/sipeka/kalkulator"
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-white text-[#0F4C81] border border-slate-200 hover:bg-slate-50 transition-colors flex items-center gap-1.5"
            >
              <Calculator className="w-4 h-4 text-[#F4B400]" />
              <span>Kalkulator PUPR</span>
            </Link>

            <Link
              href="/sipeka/permohonan/baru"
              className="px-4 py-2 rounded-lg text-xs font-bold bg-[#0F4C81] text-white hover:bg-[#0B3A63] transition-colors flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4 text-[#F4B400]" />
              <span>Ajukan Permohonan</span>
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Ringkas 4 Kolom */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="glass-card p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold">Total Permohonan</span>
            <FileText className="w-4 h-4 text-[#0F4C81]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono">{totalPermohonan}</div>
          <span className="text-[11px] text-slate-500 mt-0.5 block">Tercatat di sistem</span>
        </div>

        <div className="glass-card p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold">Dalam Proses</span>
            <Clock className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold text-sky-700 font-mono">{dalamProses}</div>
          <span className="text-[11px] text-slate-500 mt-0.5 block">Disposisi &amp; Analisis</span>
        </div>

        <div className="glass-card p-4 border-l-4 border-l-[#F4B400]">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold">Menunggu SKM</span>
            <Lock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 font-mono">{menungguSkm}</div>
          <span className="text-[11px] text-amber-700 mt-0.5 block">Perlu pengisian survei</span>
        </div>

        <div className="glass-card p-4 border-l-4 border-l-[#2E7D32]">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold">Selesai &amp; Ter-TTE</span>
            <CheckCircle2 className="w-4 h-4 text-[#2E7D32]" />
          </div>
          <div className="text-2xl font-bold text-[#2E7D32] font-mono">{selesaiArsip}</div>
          <span className="text-[11px] text-[#2E7D32] mt-0.5 block">Dokumen resmi terbit</span>
        </div>
      </div>

      <WorkflowStepper currentStatus={permohonanList[0]?.status || 'SUBMITTED'} />

      {/* Daftar Permohonan */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Daftar Berkas Permohonan Penilaian Kerusakan</h2>
            <p className="text-xs text-slate-500">Pantau proses permohonan, disposisi, dan legalitas TTE</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nomor tiket atau gedung..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0F4C81] w-52 md:w-60"
              />
            </div>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-1.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
            >
              <option value="ALL">Semua Status</option>
              <option value="SUBMITTED">Tahap 1: Pengajuan Mandiri</option>
              <option value="DISPOSISI_SUBKOORD">Tahap 2: Disposisi Kabid</option>
              <option value="DISPOSISI_TIM_TEKNIS">Tahap 3: Disposisi Subkoord</option>
              <option value="VERIFIKASI_BERKAS">Tahap 4: Verifikasi Berkas</option>
              <option value="ANALISIS_TEKNIS">Tahap 5: Analisis 2-Tahap</option>
              <option value="VALIDASI_SUBKOORD">Tahap 6: Validasi Subkoord</option>
              <option value="APPROVAL_KADIS">Tahap 8: Approval Kadis</option>
              <option value="MENUNGGU_SKM">Tahap 9: Menunggu SKM</option>
              <option value="SELESAI">Tahap 10: Selesai</option>
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Memuat data permohonan penilaian bangunan gedung...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs">
            Belum ada permohonan yang sesuai kriteria pencarian.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredList.map((item) => {
              const isLocked = item.status !== 'SELESAI';
              return (
                <div
                  key={item.id}
                  className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50 px-3 rounded-lg transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0F4C81]">
                        {item.nomor_permohonan}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        {item.alt_form === 'ALT_A' ? '1 Lantai' : item.alt_form === 'ALT_B' ? '2 Lantai' : '3+ Lantai'}
                      </span>
                      {item.butuh_survey && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          Survey Lapangan
                        </span>
                      )}
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">
                      {item.bangunan?.nama_bangunan || 'Gedung Bangunan Negara'}
                    </h4>

                    <div className="flex items-center gap-3 text-[11px] text-slate-500">
                      <span>Pemohon: {item.pengelola?.nama_lengkap || 'Pengelola BG'}</span>
                      <span>•</span>
                      <span>Tanggal: {item.created_at.split('T')[0]}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 justify-between md:justify-end">
                    <div className="text-left md:text-right">
                      <span
                        className={cn(
                          'px-2.5 py-0.5 rounded-full text-[11px] font-semibold inline-block border',
                          item.status === 'SELESAI' && 'bg-emerald-50 text-[#2E7D32] border-emerald-200',
                          item.status === 'MENUNGGU_SKM' && 'bg-amber-50 text-amber-800 border-amber-200',
                          item.status !== 'SELESAI' && item.status !== 'MENUNGGU_SKM' && 'bg-blue-50 text-[#0F4C81] border-blue-200'
                        )}
                      >
                        {item.status.replace(/_/g, ' ')}
                      </span>

                      <div className="flex items-center md:justify-end gap-1 text-[10px] text-slate-500 mt-1">
                        {isLocked ? (
                          <>
                            <Lock className="w-3 h-3 text-amber-600" />
                            <span>Unduh Terkunci (SKM)</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3 text-[#2E7D32]" />
                            <span>Surat Legal Terbuka</span>
                          </>
                        )}
                      </div>
                    </div>

                    <Link
                      href={`/sipeka/permohonan/${item.id}`}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-50 text-[#0F4C81] border border-slate-200 hover:bg-blue-50 transition-colors flex items-center gap-1"
                    >
                      <span>Detail</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
