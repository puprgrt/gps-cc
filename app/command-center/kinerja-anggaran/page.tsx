import React, { Suspense } from 'react';
import PerformanceBudgetHub from '@/components/command-center/PerformanceBudgetHub';

export const dynamic = 'force-dynamic';

export default function KinerjaAnggaranPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#070D19] text-xs text-slate-400">
          Memuat Pusat Kendali Kinerja & Anggaran PUPR…
        </div>
      }
    >
      <PerformanceBudgetHub />
    </Suspense>
  );
}
