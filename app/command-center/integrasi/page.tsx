import React, { Suspense } from 'react';
import IntegrationsHub from '@/components/command-center/IntegrationsHub';

export const dynamic = 'force-dynamic';

export default function IntegrationsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#070D19] text-xs text-slate-400">
          Memuat Pusat Integrasi Layanan…
        </div>
      }
    >
      <IntegrationsHub />
    </Suspense>
  );
}
