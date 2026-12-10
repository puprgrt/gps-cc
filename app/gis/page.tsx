import React from 'react';
import Link from 'next/link';
import { Map, ArrowLeft } from 'lucide-react';

export default function GisPage() {
  return (
    <div className="max-w-2xl mx-auto py-12">
      <div className="glass-card p-8 text-center space-y-4 border-t-4 border-t-[#2E7D32]">
        <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#2E7D32] border border-emerald-100 flex items-center justify-center mx-auto">
          <Map className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Modul GIS &amp; Peta Wilayah Sedang Dikembangkan</h1>
        <p className="text-sm text-slate-600">
          Peta geospasial interaktif infrastruktur Kabupaten Garut sedang dipersiapkan pada pembaruan berikutnya.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C81] text-white text-xs font-semibold hover:bg-[#0B3A63] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Dashboard Utama
        </Link>
      </div>
    </div>
  );
}
