"use client";

import React, { useState } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import { LogIn, AlertCircle, ShieldCheck, Landmark } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';

export default function LoginPage() {
  const { loginWithSSO, isLoading } = useAuth();
  const [error, setError] = useState('');
  const ssoEnabled = process.env.NEXT_PUBLIC_AUTH_KEYCLOAK_ENABLED === 'true';

  const handleSSOLogin = async () => {
    setError('');
    try {
      await loginWithSSO();
    } catch {
      setError('Gagal terhubung ke layanan otentikasi PUPR-ID. Silakan coba kembali.');
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F3F6F4] px-4 py-10">
      <div className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-[#E6A817] via-white to-[#176B45]" />
      <div className="absolute -right-28 -top-28 h-96 w-96 rounded-full bg-[#176B45]/[0.06]" />
      <div className="absolute -bottom-40 -left-24 h-[28rem] w-[28rem] rounded-full bg-[#123B63]/[0.06]" />
      <motion.section initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}
        className="relative z-10 w-full max-w-[460px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_60px_rgba(18,59,99,.12)]">
        <div className="h-1.5 bg-[#123B63]" />
        <div className="px-7 py-8 sm:px-10 sm:py-10">
          <div className="mb-7 flex items-center justify-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-white p-2"><Image src="/favicon.ico" alt="Identitas Kabupaten Garut" width={64} height={64} unoptimized className="h-full w-full object-contain" /></div>
            <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-white p-2"><Image src="/puri.png" alt="PURI PUPR Garut" width={64} height={64} className="h-full w-full object-contain" /></div>
          </div>
          <div className="text-center">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#EAF2ED] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.16em] text-[#176B45]"><Landmark className="h-3.5 w-3.5" /> Pemerintah Kabupaten Garut</div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#123B63]">GPS-CC Portal</h1>
            <p className="mt-2 text-sm font-medium text-slate-600">Dinas Pekerjaan Umum dan Penataan Ruang</p>
            <p className="mt-1 text-xs text-slate-500">Command Center Pelayanan Publik Kabupaten Garut</p>
          </div>
          {error && <div role="alert" className="mt-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><p>{error}</p></div>}
          <div className="mt-8 space-y-3">
            <Button type="button" onClick={handleSSOLogin} disabled={isLoading || !ssoEnabled}
              className="h-12 w-full rounded-lg bg-[#123B63] text-sm font-bold text-white shadow-sm transition hover:bg-[#0B2945]">
              <LogIn className="mr-2 h-4 w-4" /> {isLoading ? 'Menghubungkan…' : 'Masuk dengan PUPR-ID'}
            </Button>
            {!ssoEnabled && <p role="status" className="text-center text-xs text-amber-700">Akses PUPR-ID belum dikonfigurasi pada lingkungan ini. Hubungi administrator sistem.</p>}
          </div>
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#D8E5DC] bg-[#F4F8F5] p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#176B45]" />
            <div><p className="text-xs font-bold text-[#123B63]">Akses resmi dan terlindungi</p><p className="mt-1 text-xs leading-relaxed text-slate-600">Gunakan akun dinas melalui PUPR-ID. Kredensial tidak ditampilkan atau disimpan pada halaman ini.</p></div>
          </div>
          <p className="mt-7 text-center text-[11px] leading-relaxed text-slate-500">Sistem informasi dan koordinasi layanan infrastruktur daerah<br /><span className="font-semibold text-slate-600">Kabupaten Garut · Jawa Barat</span></p>
        </div>
        <div className="flex h-1.5"><div className="w-1/3 bg-[#E6A817]" /><div className="w-1/3 bg-white border-y border-slate-100" /><div className="w-1/3 bg-[#176B45]" /></div>
      </motion.section>
    </main>
  );
}
