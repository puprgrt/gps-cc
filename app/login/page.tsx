"use client";

import React, { useState } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import { LogIn, AlertCircle, ShieldCheck, Landmark, Mail, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const router = useRouter();
  const { loginWithSSO, loginWithCredentials, isLoading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleGoogleLogin = async () => {
    setError("");
    setIsSubmitting(true);
    try {
      await loginWithSSO();
    } catch {
      setError("Google Sign-In belum tersedia atau gagal terhubung. Pastikan provider Google aktif di Supabase Auth.");
      setIsSubmitting(false);
    }
  };

  const handleEmailLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await loginWithCredentials(email, password);
      router.replace("/");
      router.refresh();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Login gagal. Silakan periksa kembali akun Anda.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const busy = isLoading || isSubmitting;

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

          <form onSubmit={handleEmailLogin} className="mt-8 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-xs font-semibold text-slate-700">Email akun PUPR-ID</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input id="email" name="email" type="email" autoComplete="username" required value={email}
                  onChange={(event) => setEmail(event.target.value)} placeholder="nama@instansi.go.id"
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-[#176B45] focus:ring-2 focus:ring-[#176B45]/15" />
              </div>
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-semibold text-slate-700">Kata sandi</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input id="password" name="password" type="password" autoComplete="current-password" required value={password}
                  onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan kata sandi"
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-[#176B45] focus:ring-2 focus:ring-[#176B45]/15" />
              </div>
            </div>
            <Button type="submit" disabled={busy || !email.trim() || !password}
              className="h-12 w-full rounded-lg bg-[#123B63] text-sm font-bold text-white shadow-sm transition hover:bg-[#0B2945]">
              <LogIn className="mr-2 h-4 w-4" /> {busy ? "Memverifikasi akun…" : "Masuk dengan Email"}
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3"><div className="h-px flex-1 bg-slate-200" /><span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">atau</span><div className="h-px flex-1 bg-slate-200" /></div>

          <Button type="button" onClick={handleGoogleLogin} disabled={busy}
            className="h-12 w-full rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50">
            <svg aria-hidden="true" viewBox="0 0 48 48" className="mr-2 h-4 w-4"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.25 5.48-4.73 7.18l7.64 5.93c4.46-4.12 7.13-10.2 7.13-17.58Z" /><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.75-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78l7.97-6.19Z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.87l-7.64-5.93c-2.12 1.42-4.84 2.27-8.26 2.27-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" /></svg>
            Masuk dengan Google
          </Button>

          <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#D8E5DC] bg-[#F4F8F5] p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#176B45]" />
            <div><p className="text-xs font-bold text-[#123B63]">Akses resmi dan terlindungi</p><p className="mt-1 text-xs leading-relaxed text-slate-600">Gunakan akun yang telah terdaftar pada Supabase Auth PUPR-ID. Hak akses ditentukan dari profil akun yang tersimpan di sistem.</p></div>
          </div>
          <p className="mt-7 text-center text-[11px] leading-relaxed text-slate-500">Sistem informasi dan koordinasi layanan infrastruktur daerah<br /><span className="font-semibold text-slate-600">Kabupaten Garut · Jawa Barat</span></p>
        </div>
        <div className="flex h-1.5"><div className="w-1/3 bg-[#E6A817]" /><div className="w-1/3 border-y border-slate-100 bg-white" /><div className="w-1/3 bg-[#176B45]" /></div>
      </motion.section>
    </main>
  );
}
