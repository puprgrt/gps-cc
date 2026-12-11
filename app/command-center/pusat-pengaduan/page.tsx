import { Suspense } from 'react';
import ComplaintCoordinationHub from '@/components/command-center/ComplaintCoordinationHub';

export const metadata = {
  title: 'Pusat Pengaduan & Koordinasi | PUPR Command Center',
};

export default function PusatPengaduanPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#070D19]" />}>
      <ComplaintCoordinationHub />
    </Suspense>
  );
}
