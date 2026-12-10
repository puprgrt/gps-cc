'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { LogIn, KeyRound, AlertCircle, ShieldCheck, Eye, EyeOff, ChevronDown } from 'lucide-react';
import { useAuth, getActiveBrowserUrl } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';

export default function LoginPage() {
  const router = useRouter();
  const { loginWithSSO, loginWithCredentials, isLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showAccounts, setShowAccounts] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isBusy = isLoading || isSubmitting;

  const navigateOnActiveOrigin = (targetPath: string) => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      window.location.assign(getActiveBrowserUrl(targetPath));
      return;
    }
    router.push(targetPath);
    router.refresh();
  };

  const routeByEmailOrRole = (targetEmail: string, role?: string) => {
    const lowerEmail = targetEmail.toLowerCase();
    const isPimpinanEmail =
      lowerEmail === 'kadis.pupr@gps.cc' ||
      lowerEmail === 'sekdis.pupr@gps.cc' ||
      lowerEmail === 'kadis@pupr.garut.id';
    const isBidangEmail = BIDANG_LIST_ORDER.some(
      (b) => BIDANG_META_MAP[b].defaultEmail.toLowerCase() === lowerEmail
    );

    if (role === 'kepala_dinas' || role === 'sekretaris_dinas' || isPimpinanEmail) {
      navigateOnActiveOrigin('/pimpinan');
    } else if (role === 'bidang' || isBidangEmail) {
      navigateOnActiveOrigin('/bidang');
    } else {
      navigateOnActiveOrigin('/');
    }
  };

  const handleCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Mohon masukkan email dan kata sandi akun Anda.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await loginWithCredentials(trimmedEmail, password);
      if (result.ok) {
        routeByEmailOrRole(trimmedEmail, result.role);
      } else {
        setError(result.error || 'Email atau kata sandi tidak sesuai.');
      }
    } catch {
      setError('Gagal terhubung ke layanan otentikasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSSOLogin = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await loginWithSSO();
    } catch {
      setError('Gagal terhubung ke layanan otentikasi PUPR-ID.');
      setIsSubmitting(false);
    }
  };

  const handleAdminLogin = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      const result = await loginWithCredentials('admin@garutkab.go.id', 'PUPRAdmin2024!');
      if (result.ok) {
        navigateOnActiveOrigin('/');
      } else {
        setError(result.error || 'Gagal login ke akun Admin PUPR.');
      }
    } catch {
      setError('Gagal login ke akun Admin PUPR.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative w-full min-h-screen flex flex-col items-center justify-center bg-[#F4F6F9] p-4 overflow-x-hidden">
      {/* Subtle PUPR Navy Top Institutional Header Strip */}
      <div className="fixed top-0 inset-x-0 h-1.5 bg-gradient-to-r from-[#0F4C81] via-[#F4B400] to-[#2E7D32] z-20" />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="modal-container-auth w-[92vw] sm:w-[460px] max-w-[460px] shrink-0 p-7 sm:p-9 my-6 rounded-2xl bg-white border border-slate-200 border-t-4 border-t-[#0F4C81] shadow-lg relative z-10 flex flex-col items-center"
      >
        {/* Header Logo Garut & PURI */}
        <div className="flex flex-col items-center mb-6 w-full">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="h-14 w-14 bg-slate-50 p-2 rounded-xl flex items-center justify-center border border-slate-200">
              <img src="/favicon.ico" alt="Logo Kabupaten Garut" className="h-10 w-10 object-contain" />
            </div>
            <div className="h-14 w-14 bg-slate-50 p-2 rounded-xl flex items-center justify-center border border-slate-200">
              <img src="/puri.png" alt="Logo PURI PUPR Garut" className="h-10 w-10 object-contain" />
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[#0F4C81] text-[11px] font-bold tracking-wide mb-2">
            DINAS PUPR KABUPATEN GARUT
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 text-center tracking-tight">
            Portal GPS-CC
          </h1>
          <p className="text-slate-500 text-xs sm:text-sm mt-1 text-center">
            Garut Public Service AI Command Center
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="w-full bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl flex items-start gap-2.5 mb-4"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-xs font-medium leading-relaxed">{error}</p>
          </motion.div>
        )}

        {/* Form Login Minimalis */}
        <form onSubmit={handleCredentialSubmit} className="w-full space-y-3.5">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Resmi / Akun Terdaftar
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@garutkab.go.id / @gps.cc"
              disabled={isBusy}
              className="w-full h-10 px-3.5 rounded-lg bg-slate-50 border border-slate-300 text-slate-900 placeholder:text-slate-500 text-sm focus:outline-none focus:bg-white focus:border-[#0F4C81] transition-colors"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kata Sandi
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                disabled={isBusy}
                className="w-full h-10 pl-3.5 pr-10 rounded-lg bg-slate-50 border border-slate-300 text-slate-900 placeholder:text-slate-500 text-sm focus:outline-none focus:bg-white focus:border-[#0F4C81] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            className="w-full bg-[#0F4C81] hover:bg-[#0B3A63] text-white font-bold h-11 py-2.5 px-5 rounded-lg shadow-sm transition-all flex items-center justify-center text-sm cursor-pointer"
            disabled={isBusy}
          >
            <LogIn className="w-4 h-4 mr-2 shrink-0 text-[#F4B400]" />
            <span>{isBusy ? 'Memproses Login...' : 'Masuk ke Sistem'}</span>
          </Button>
        </form>

        {/* Secondary Actions */}
        <div className="grid grid-cols-2 gap-2.5 w-full mt-3">
          <Button
            type="button"
            variant="outline"
            onClick={handleAdminLogin}
            className="w-full bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#0F4C81] font-semibold h-9 px-3 rounded-lg transition-colors flex items-center justify-center text-xs cursor-pointer"
            disabled={isBusy}
          >
            <KeyRound className="w-3.5 h-3.5 mr-1.5 shrink-0 text-amber-600" />
            <span>Admin Demo</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleSSOLogin}
            className="w-full bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#0F4C81] font-semibold h-9 px-3 rounded-lg transition-colors flex items-center justify-center text-xs cursor-pointer"
            disabled={isBusy}
          >
            <ShieldCheck className="w-3.5 h-3.5 mr-1.5 shrink-0 text-[#2E7D32]" />
            <span>SSO PUPR-ID</span>
          </Button>
        </div>

        {/* Collapsible Account Reference */}
        <div className="w-full mt-5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAccounts((prev) => !prev)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F4C81] shrink-0" />
              <span>Daftar Akun Pimpinan, 7 Bidang &amp; Demo</span>
            </span>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showAccounts ? 'rotate-180' : ''}`} />
          </button>

          {showAccounts && (
            <div className="px-3.5 pb-3 pt-2 border-t border-slate-200 space-y-2.5 font-mono text-[11px] bg-white">
              <div className="space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Super Admin:</span>
                  <button
                    type="button"
                    onClick={() => setEmail('admin@garutkab.go.id')}
                    className="text-[#0F4C81] font-semibold hover:underline cursor-pointer"
                  >
                    admin@garutkab.go.id
                  </button>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Password Demo:</span>
                  <span className="text-amber-700 font-bold">PUPRAdmin2024!</span>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-2 space-y-1">
                <div className="text-[10px] font-sans font-semibold text-slate-500 uppercase tracking-wider">
                  Akun Pimpinan &amp; 7 Bidang (Klik untuk isi email)
                </div>
                <div className="grid grid-cols-1 gap-1 pt-0.5">
                  {[
                    { label: 'Kepala Dinas', email: 'kadis.pupr@gps.cc' },
                    { label: 'Sekretaris Dinas', email: 'sekdis.pupr@gps.cc' },
                    ...BIDANG_LIST_ORDER.map((b) => ({
                      label: BIDANG_META_MAP[b].shortLabel,
                      email: BIDANG_META_MAP[b].defaultEmail,
                    })),
                  ].map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setShowAccounts(false);
                      }}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-slate-50 hover:bg-blue-50 text-left transition-colors cursor-pointer"
                    >
                      <span className="font-sans text-slate-700 font-medium">{acc.label}</span>
                      <span className="text-[#0F4C81]">{acc.email}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-slate-500 text-[11px] mt-5 leading-relaxed w-full">
          Terintegrasi dengan <span className="font-semibold text-[#0F4C81]">Platform Digital Terpadu DPUPR Kab. Garut</span>
        </p>
      </motion.div>
    </div>
  );
}
