import React, { Suspense } from 'react';
import PuriAiWorkspace from '@/components/command-center/PuriAiWorkspace';

export const dynamic = 'force-dynamic';

export default function PuriAiPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#070D19] text-xs text-slate-400">
          Memuat Ruang Kerja PURI AI…
        </div>
      }
    >
      <PuriAiWorkspace />
    </Suspense>
  );
}
