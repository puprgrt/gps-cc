'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, MapPinned, MapPin, MessageSquareWarning, Construction } from 'lucide-react';
import { useDashboard } from '@/hooks/useDashboard';

export default function GISPage() {
  const { recentComplaints, loading, error, refetch } = useDashboard();

  return (
    <section className="mx-auto w-full max-w-6xl space-y-5 py-4">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#176B45]">Pemerintah Kabupaten Garut · Dinas PUPR</p>
        <div className="mt-2 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EAF2ED] text-[#176B45]"><MapPinned className="h-5 w-5" /></span>
          <h1 className="text-2xl font-bold tracking-tight text-[#123B63] sm:text-3xl">GIS & Peta Infrastruktur</h1>
        </div>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600">Halaman ini menyiapkan alur pemantauan lokasi laporan infrastruktur. Peta tematik belum ditampilkan karena integrasi koordinat dan layer spasial belum tersedia pada data yang dapat dibaca modul ini.</p>
      </header>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-2">
          <div className="flex items-center gap-2 text-[#176B45]"><Construction className="h-4 w-4" /><h2 className="text-sm font-bold text-slate-900">Kesiapan data spasial</h2></div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">Lokasi berupa teks alamat atau nama wilayah dapat dipantau dari daftar pengaduan, tetapi belum cukup untuk memplot titik koordinat secara akurat. Kami tidak menampilkan pin perkiraan.</p>
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Status: menunggu integrasi latitude/longitude atau geometri resmi untuk setiap aset dan laporan.</div>
          <Link href="/pengaduan" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#123B63] px-4 py-2.5 text-xs font-semibold text-white">Buka daftar pengaduan <ArrowUpRight className="h-3.5 w-3.5" /></Link>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <MapPin className="h-5 w-5 text-[#176B45]" />
          <p className="mt-3 text-xs font-medium text-slate-500">Pengaduan terbaru tersedia</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{loading ? '—' : recentComplaints.length}</p>
          <p className="mt-1 text-xs text-slate-500">Laporan yang dapat ditinjau untuk kelengkapan lokasi</p>
          {error && <button type="button" onClick={() => refetch()} className="mt-3 text-xs font-semibold text-[#123B63] underline">Muat ulang data</button>}
        </article>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div><h2 className="text-sm font-bold text-slate-900">Laporan dengan informasi lokasi</h2><p className="mt-1 text-xs text-slate-500">Informasi berikut berasal dari ringkasan laporan terbaru, bukan titik peta.</p></div>
          <MessageSquareWarning className="h-5 w-5 text-[#176B45]" />
        </div>
        {loading ? <p className="py-8 text-center text-sm text-slate-500" role="status">Memuat laporan…</p> : recentComplaints.length ? (
          <div className="mt-4 divide-y divide-slate-100">
            {recentComplaints.map((item) => <div key={item.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-sm font-semibold text-slate-800">{item.judul}</p><p className="mt-1 text-xs text-slate-500">{item.kecamatan || item.lokasi || 'Lokasi belum dicantumkan'}</p></div><span className="w-fit rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">{item.prioritas || 'NORMAL'}</span></div>)}
          </div>
        ) : <p className="py-8 text-center text-sm text-slate-500">{error || 'Belum ada laporan terbaru yang dapat ditampilkan.'}</p>}
      </section>
    </section>
  );
}
