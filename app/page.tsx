'use client';

import React from 'react';
import Link from 'next/link';
import {
  Activity, AlertCircle, ArrowUpRight, Building2, CalendarDays,
  CheckCircle2, Clock3, FileCheck2, MapPinned, RefreshCw, ShieldCheck,
  Users, ClipboardList, CircleHelp
} from 'lucide-react';
import { useDashboard } from '@/hooks/useDashboard';
import { AIAssistantWidget } from '@/components/dashboard/AIAssistantWidget';

const layananIcons: Record<string, React.ReactNode> = {
  KRK: <MapPinned className="h-4 w-4" />,
  PKKPR: <FileCheck2 className="h-4 w-4" />,
  PBG: <Building2 className="h-4 w-4" />,
  SLF: <ShieldCheck className="h-4 w-4" />,
};

export default function Dashboard() {
  const { metrics, layanan, recentComplaints, loading, error, isLiveSyncing, lastUpdated, refetch } = useDashboard();

  const total = metrics?.totalPermohonan ?? null;
  const completion = metrics?.persentasePenyelesaian ?? null;
  const selesai = total === null || completion === null ? null : Math.round(total * (completion / 100));
  const proses = total === null || selesai === null ? null : Math.max(0, total - selesai);
  const pengaduan = metrics?.totalPengaduan ?? null;
  const maxLayanan = Math.max(1, ...layanan.map((item) => item.total ?? 0));

  const cards = [
    { label: 'Total permohonan', value: total, detail: 'Sumber data permohonan belum terhubung', icon: <ClipboardList className="h-5 w-5" />, tone: 'blue' },
    { label: 'Permohonan selesai', value: selesai, detail: completion === null ? 'Indikator belum tersedia' : `${completion}% dari total permohonan`, icon: <CheckCircle2 className="h-5 w-5" />, tone: 'green' },
    { label: 'Dalam proses', value: proses, detail: 'Indikator belum tersedia', icon: <Clock3 className="h-5 w-5" />, tone: 'amber' },
    { label: 'Pengaduan masuk', value: pengaduan, detail: 'Berdasarkan data tiket pengaduan', icon: <AlertCircle className="h-5 w-5" />, tone: 'rose' },
  ];

  return (
    <main className="gov-dashboard min-h-screen w-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6">
        <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Pemerintah Kabupaten Garut · Dinas PUPR
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Command Center Pelayanan Publik</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">Ringkasan operasional permohonan, pengaduan, dan layanan infrastruktur daerah.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              <span className={`h-2 w-2 rounded-full ${isLiveSyncing ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {isLiveSyncing ? 'Realtime aktif' : 'Sinkronisasi berkala'}
              <span className="hidden text-slate-400 sm:inline">· {lastUpdated.toLocaleTimeString('id-ID')}</span>
            </div>
            <button onClick={() => refetch()} className="inline-flex items-center gap-2 rounded-lg bg-[#123B63] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0d2f50]">
              <RefreshCw className="h-3.5 w-3.5" /> Segarkan data
            </button>
          </div>
        </header>

        <section aria-labelledby="overview-heading">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 id="overview-heading" className="text-sm font-bold text-slate-900">Ikhtisar pelayanan</h2>
              <p className="mt-0.5 text-xs text-slate-500">Angka diperoleh dari ringkasan data aplikasi.</p>
            </div>
            <span className="text-xs text-slate-500">Pembaruan terakhir: {lastUpdated.toLocaleString('id-ID')}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <article key={card.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500">{card.label}</p>
                    <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">{loading || card.value === null ? 'Belum tersedia' : card.value.toLocaleString('id-ID')}</p>
                  </div>
                  <div className={`rounded-lg p-2.5 ${card.tone === 'blue' ? 'bg-blue-50 text-blue-800' : card.tone === 'green' ? 'bg-emerald-50 text-emerald-700' : card.tone === 'amber' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'}`}>
                    {card.icon}
                  </div>
                </div>
                <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">{card.detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <article className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Status layanan</h2>
                <p className="mt-1 text-xs text-slate-500">Jumlah permohonan dan capaian SLA per jenis layanan.</p>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">Operasional</span>
            </div>
            {loading && layanan.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500" role="status">Memuat ringkasan layanan…</div>
            ) : error && layanan.length === 0 ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-6 text-center">
                <p className="text-sm font-semibold text-rose-800">Data layanan gagal dimuat</p>
                <p className="mt-1 text-xs text-rose-700">Periksa koneksi layanan, lalu segarkan data.</p>
                <button type="button" onClick={() => refetch()} className="mt-3 rounded-lg bg-[#123B63] px-3 py-2 text-xs font-semibold text-white">Coba lagi</button>
              </div>
            ) : layanan.length ? (
              <div className="divide-y divide-slate-100">
                {layanan.map((item) => (
                  <div key={item.nama} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="rounded-lg bg-blue-50 p-2 text-blue-800">{layananIcons[item.nama] || <FileCheck2 className="h-4 w-4" />}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">{item.nama}</p>
                      <p className="mt-0.5 text-xs text-slate-500">SLA {item.sla ?? 0}%</p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`Volume ${item.nama}: ${item.total ?? 0} permohonan`}><div className="h-full rounded-full bg-[#176B45]" style={{ width: `${Math.max(0, Math.min(100, ((item.total ?? 0) / maxLayanan) * 100))}%` }} /></div>
                    </div>
                    <p className="text-lg font-bold tabular-nums text-slate-900">{(item.total ?? 0).toLocaleString('id-ID')}</p>
                    <span className="text-xs text-slate-400">permohonan</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
                <CircleHelp className="mx-auto h-6 w-6 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700">Data layanan belum tersedia</p>
                <p className="mt-1 text-xs text-slate-500">Data akan ditampilkan setelah sumber layanan berhasil dimuat.</p>
              </div>
            )}
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Pengaduan terbaru</h2>
                <p className="mt-1 text-xs text-slate-500">Laporan masyarakat yang perlu dipantau.</p>
              </div>
              <Link href="/pengaduan" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:text-blue-950">Lihat semua <ArrowUpRight className="h-3.5 w-3.5" /></Link>
            </div>
            {loading && recentComplaints.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500" role="status">Memuat pengaduan terbaru…</div>
            ) : error && recentComplaints.length === 0 ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-6 text-center text-xs text-rose-800">Data pengaduan belum dapat dimuat. <button type="button" onClick={() => refetch()} className="font-semibold underline">Coba lagi</button></div>
            ) : recentComplaints.length ? (
              <div className="space-y-3">
                {recentComplaints.slice(0, 5).map((item, index) => {
                  const critical = item.prioritas === 'KRITIS';
                  const high = item.prioritas === 'TINGGI';
                  return (
                    <div key={item.id || index} className="flex gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                      <div className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${critical ? 'bg-rose-600' : high ? 'bg-amber-500' : 'bg-blue-500'}`} />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-medium text-slate-800">{item.judul}</p>
                        <p className="mt-1 text-xs text-slate-500">{item.kecamatan || item.lokasi || 'Lokasi belum dicantumkan'}</p>
                      </div>
                      <span className={`h-fit rounded px-2 py-1 text-[10px] font-bold ${critical ? 'bg-rose-50 text-rose-700' : high ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}>{item.prioritas || 'NORMAL'}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
                <AlertCircle className="mx-auto h-6 w-6 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700">Belum ada pengaduan terbaru</p>
                <p className="mt-1 text-xs text-slate-500">Pengaduan akan muncul di sini setelah diterima sistem.</p>
              </div>
            )}
          </article>
        </section>

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Link href="/gis" className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-300 hover:shadow-sm">
            <div className="rounded-lg bg-blue-50 p-3 text-blue-800"><MapPinned className="h-5 w-5" /></div>
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">Peta GIS</p><p className="mt-0.5 text-xs text-slate-500">Buka sebaran layanan dan lokasi pengaduan</p></div>
            <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:text-blue-800" />
          </Link>
          <Link href="/analisis" className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-300 hover:shadow-sm">
            <div className="rounded-lg bg-emerald-50 p-3 text-emerald-700"><Activity className="h-5 w-5" /></div>
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">Analisis kinerja</p><p className="mt-0.5 text-xs text-slate-500">Lihat indikator dan tren pelayanan</p></div>
            <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:text-blue-800" />
          </Link>
          <Link href="/pegawai" className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-300 hover:shadow-sm">
            <div className="rounded-lg bg-amber-50 p-3 text-amber-700"><Users className="h-5 w-5" /></div>
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">Data pegawai</p><p className="mt-0.5 text-xs text-slate-500">Akses informasi petugas dan penugasan</p></div>
            <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:text-blue-800" />
          </Link>
        </section>

        <footer className="flex flex-col gap-1 border-t border-slate-200 pt-4 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>GPS-CC · Garut Public Service AI Command Center</span>
          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Data operasional mengikuti pembaruan sistem</span>
        </footer>
      </div>
      <AIAssistantWidget />
    </main>
  );
}
