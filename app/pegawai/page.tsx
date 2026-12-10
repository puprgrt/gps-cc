import React from 'react';
import Link from 'next/link';
import { Users, ArrowLeft } from 'lucide-react';

export default function PegawaiPage() {
  return (
    <div className="max-w-2xl mx-auto py-12">
      <div className="glass-card p-8 text-center space-y-4 border-t-4 border-t-[#0F4C81]">
        <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#0F4C81] border border-blue-100 flex items-center justify-center mx-auto">
          <Users className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Modul Pegawai &amp; Operator Sedang Dikembangkan</h1>
        <p className="text-sm text-slate-600">
          Daftar kepegawaian terintegrasi sedang dipersiapkan. Anda tetap dapat melihat PIC 7 Bidang melalui Portal Bidang.
        </p>
        <Link
          href="/bidang"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C81] text-white text-xs font-semibold hover:bg-[#0B3A63] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Buka Portal 7 Bidang
        </Link>
      </div>
    </div>
  );
}
