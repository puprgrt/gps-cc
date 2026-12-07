import React from 'react';
import { ChartNoAxesCombined, Construction, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function PlaceholderPage() {
  return (
    <section className="mx-auto flex min-h-[62vh] w-full max-w-5xl items-center justify-center py-10">
      <div className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="h-1.5 bg-gradient-to-r from-[#E6A817] via-white to-[#176B45]" />
        <div className="px-6 py-12 text-center sm:px-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF2ED] text-[#176B45]"><ChartNoAxesCombined className="h-7 w-7" /></div>
          <p className="mt-5 text-[10px] font-extrabold uppercase tracking-[.18em] text-[#176B45]">Pemerintah Kabupaten Garut · Dinas PUPR</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#123B63]">Analisis Kinerja</h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600">Ruang analisis indikator pelayanan dan kinerja perangkat daerah. Fitur akan tersedia setelah integrasi data diselesaikan.</p>
          <div className="mx-auto mt-7 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800"><Construction className="h-3.5 w-3.5" /> Modul dalam tahap pengembangan</div>
          <div className="mt-8"><Link href="/" className="inline-flex items-center gap-2 rounded-lg bg-[#123B63] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0B2945]"><ArrowLeft className="h-3.5 w-3.5" /> Kembali ke dashboard</Link></div>
        </div>
      </div>
    </section>
  );
}
