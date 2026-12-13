import { Suspense } from 'react';
import InfrastructureCenter from '@/components/command-center/InfrastructureCenter';

export const metadata = { title: 'Pusat Infrastruktur | GPS-CC' };

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#070D19]" />}>
      <InfrastructureCenter />
    </Suspense>
  );
}
