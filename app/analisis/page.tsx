'use client';

import React from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, RefreshCw, TrendingUp } from 'lucide-react';
import { useDashboard } from '@/hooks/useDashboard';

export default function AnalyticsPage() {
  const { metrics, layanan, loading, error, lastUpdated, refetch } = useDashboard();
  const maxTotal = Math.max(1, ...layanan.map((item) => item.total || 0));
  const indicators = [
    { label: 'Total permohonan', value: metrics?.totalPermohonan ?? 0, suffix: 'berkas' },
    { label: 'Kepatuhan SLA', value: metrics?.slaKepatuhan ?? 0, suffix: '%' },
    { label: 'Indeks kepuasan', value: metrics?.ikm ?? 0, suffix: '/100' },
    { label: 'Pengaduan masuk', value: metrics?.totalPengaduan ?? 0, suffix: 'laporan' },
  ];

  return (
    <section className="mx-auto w-full max-w-6xl space-y-5 py-4">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-8">
        <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#176B45]">Pemerintah Kabupaten Garut · Dinas PUPR</p><h1 className="mt-2 text-2xl font-bold tracking-tight text-[#123B63] sm:text-3xl">Analisis Kinerja Layanan</h1><p className="mt-2 text-sm text-slate-600">Indikator operasional dari sumber data dashboard GPS-CC.</p></div>
        <button type="button" onClick={() => refetch()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#123B63] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60"><RefreshCw className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} /> Segarkan</button>
      </header>
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{error}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {indicators.map((item) => <article key={item.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-medium text-slate-500">{item.label}</p><p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{loading ? '—' : item.value.toLocaleString('id-ID')}<span className="ml-1 text-xs font-medium text-slate-500">{item.suffix}</span></p></article>)}
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between"><div><h2 className="text-sm font-bold text-slate-900">Volume permohonan per layanan</h2><p className="mt-1 text-xs text-slate-500">Perbandingan jumlah berkas pada data yang tersedia.</p></div><TrendingUp className="h-5 w-5 text-[#176B45]" /></div>
        {loading && layanan.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">Memuat data…</p> : layanan.length ? <div className="mt-5 space-y-4">{layanan.map((item) => <div key={item.id}><div className="mb-1.5 flex items-center justify-between gap-3"><span className="text-xs font-semibold text-slate-700">{item.nama}</span><span className="text-xs font-bold tabular-nums text-slate-900">{item.total.toLocaleString('id-ID')}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#176B45]" style={{ width: `${Math.max(0, Math.min(100, (item.total / maxTotal) * 100))}%` }} /></div><p className="mt-1 text-[10px] text-slate-500">Selesai {item.selesai} · Proses {item.proses} · SLA {item.sla}%</p></div>)}</div> : <p className="py-10 text-center text-sm text-slate-500">Belum ada data layanan.</p>}
      </section>
      <p className="text-right text-[10px] text-slate-500">Pembaruan terakhir: {lastUpdated.toLocaleString('id-ID')}</p>
      <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[#123B63]"><ArrowLeft className="h-3.5 w-3.5" /> Kembali ke dashboard</Link>
    </section>
  );
}
