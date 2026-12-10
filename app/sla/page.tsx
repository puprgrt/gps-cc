import React from 'react';
import Link from 'next/link';
import { Clock, ArrowLeft } from 'lucide-react';

export default function SlaPage() {
  return (
    <div className="max-w-2xl mx-auto py-12">
      <div className="glass-card p-8 text-center space-y-4 border-t-4 border-t-[#F4B400]">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto">
          <Clock className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Modul Monitoring SLA Sedang Dikembangkan</h1>
        <p className="text-sm text-slate-600">
          Untuk melihat rincian SLA per bidang saat ini, Anda dapat menggunakan menu Portal 7 Bidang atau SPMS Executive.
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
