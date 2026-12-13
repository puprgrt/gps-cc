'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { LogIn, AlertCircle, ShieldCheck, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { useAuth, getActiveBrowserUrl } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { BIDANG_LIST_ORDER, BIDANG_META_MAP } from '@/constants/bidangCatalog';
import { findUptByEmail } from '@/constants/uptCatalog';
import {
  ENTRANCE_VARIANTS,
  TRANSITION_PRESETS,
  getMinimalVariants,
  resolveTransition,
} from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { StaggerGroup, StaggerItem } from '@/components/motion/MotionPrimitives';

export default function LoginPage() {
  const router = useRouter();
  const { loginWithSSO, loginWithCredentials, isLoading } = useAuth();
  const { isMinimal } = useMotionPreferences();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginFeedback, setLoginFeedback] = useState<'idle' | 'success' | 'error'>('idle');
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
    const isUptEmail = Boolean(findUptByEmail(lowerEmail));

    if (role === 'kepala_dinas' || role === 'sekretaris_dinas' || isPimpinanEmail) {
      navigateOnActiveOrigin('/pimpinan');
    } else if (role === 'upt' || isUptEmail) {
      navigateOnActiveOrigin('/upt');
    } else if (role === 'bidang' || isBidangEmail) {
      navigateOnActiveOrigin('/bidang');
    } else {
      navigateOnActiveOrigin('/');
    }
  };

  const handleCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoginFeedback('idle');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLoginFeedback('error');
      setError('Mohon masukkan email dan kata sandi akun Anda.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await loginWithCredentials(trimmedEmail, password);
      if (result.ok) {
        setLoginFeedback('success');
        routeByEmailOrRole(trimmedEmail, result.role);
      } else {
        setLoginFeedback('error');
        setError(result.error || 'Email atau kata sandi tidak sesuai.');
      }
    } catch {
      setLoginFeedback('error');
      setError('Gagal terhubung ke layanan otentikasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSSOLogin = async () => {
    setError('');
    setLoginFeedback('idle');
    setIsSubmitting(true);
    try {
      await loginWithSSO();
    } catch {
      setLoginFeedback('error');
      setError('Gagal terhubung ke layanan otentikasi PUPR-ID.');
      setIsSubmitting(false);
    }
  };

  const cardVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.scaleFade)
    : ENTRANCE_VARIANTS.scaleFade;

  return (
    <div className="relative w-full min-h-screen flex flex-col items-center justify-center bg-[#F4F6F9] p-4 overflow-x-hidden">
      {/* Subtle PUPR Navy Top Institutional Header Strip */}
      <div className="fixed top-0 inset-x-0 h-1.5 bg-gradient-to-r from-[#0F4C81] via-[#F4B400] to-[#2E7D32] z-20" />

      <motion.div
        initial="hidden"
        animate="visible"
        variants={cardVariants}
        className="modal-container-auth w-[92vw] sm:w-[460px] max-w-[460px] shrink-0 p-7 sm:p-9 my-6 rounded-2xl bg-white border border-slate-200 border-t-4 border-t-[#0F4C81] shadow-lg relative z-10 flex flex-col items-center"
      >
        <StaggerGroup className="w-full flex flex-col items-center">
          {/* Header Logo Garut & PURI */}
          <StaggerItem className="flex flex-col items-center mb-6 w-full">
            <div className="flex items-center justify-center gap-3 mb-4">
              <motion.div
                whileHover={isMinimal ? undefined : { scale: 1.05 }}
                transition={resolveTransition(TRANSITION_PRESETS.micro, isMinimal)}
                className="h-14 w-14 bg-slate-50 p-2 rounded-xl flex items-center justify-center border border-slate-200"
              >
                <img src="/favicon.ico" alt="Logo Kabupaten Garut" className="h-10 w-10 object-contain" />
              </motion.div>
              <motion.div
                whileHover={isMinimal ? undefined : { scale: 1.05 }}
                transition={resolveTransition(TRANSITION_PRESETS.micro, isMinimal)}
                className="h-14 w-14 bg-slate-50 p-2 rounded-xl flex items-center justify-center border border-slate-200"
              >
                <img src="/puri.png" alt="Logo PURI PUPR Garut" className="h-10 w-10 object-contain" />
              </motion.div>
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
          </StaggerItem>

          {/* Animated Validation / Auth Feedback */}
          <AnimatePresence initial={false}>
            {error && (
              <motion.div
                role="alert"
                initial={isMinimal ? { opacity: 0 } : { opacity: 0, height: 0, y: -4 }}
                animate={isMinimal ? { opacity: 1 } : { opacity: 1, height: 'auto', y: 0 }}
                exit={isMinimal ? { opacity: 0 } : { opacity: 0, height: 0, y: -4 }}
                transition={resolveTransition(TRANSITION_PRESETS.dropdown, isMinimal)}
                className="w-full overflow-hidden mb-4"
              >
                <div className="w-full bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <p className="text-xs font-medium leading-relaxed">{error}</p>
                </div>
              </motion.div>
            )}

            {loginFeedback === 'success' && !error && (
              <motion.div
                role="status"
                initial={isMinimal ? { opacity: 0 } : { opacity: 0, height: 0, y: -4 }}
                animate={isMinimal ? { opacity: 1 } : { opacity: 1, height: 'auto', y: 0 }}
                exit={isMinimal ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={resolveTransition(TRANSITION_PRESETS.micro, isMinimal)}
                className="w-full overflow-hidden mb-4"
              >
                <div className="w-full bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-xl flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <p className="text-xs font-semibold">Otentikasi berhasil. Mengarahkan ke portal...</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Form Login */}
          <StaggerItem className="w-full">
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
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (loginFeedback !== 'idle') setLoginFeedback('idle');
                  }}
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
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (loginFeedback !== 'idle') setLoginFeedback('idle');
                    }}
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
                isLoading={isBusy}
                loadingLabel="Memproses Login..."
                feedbackState={loginFeedback}
                className="w-full bg-[#0F4C81] hover:bg-[#0B3A63] text-white font-bold h-11 py-2.5 px-5 rounded-lg shadow-sm flex items-center justify-center text-sm cursor-pointer"
                disabled={isBusy}
              >
                <LogIn className="w-4 h-4 mr-2 shrink-0 text-[#F4B400]" />
                <span>{loginFeedback === 'success' ? 'Masuk Berhasil' : 'Masuk ke Sistem'}</span>
              </Button>
            </form>
          </StaggerItem>

          {/* SSO Action */}
          <StaggerItem className="w-full mt-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleSSOLogin}
              className="w-full bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#0F4C81] font-semibold h-10 px-4 rounded-lg flex items-center justify-center text-xs cursor-pointer"
              disabled={isBusy}
            >
              <ShieldCheck className="w-4 h-4 mr-2 shrink-0 text-[#2E7D32]" />
              <span>Masuk dengan SSO PUPR-ID</span>
            </Button>
          </StaggerItem>

          <StaggerItem className="w-full">
            <p className="text-center text-slate-500 text-[11px] mt-5 leading-relaxed w-full">
              Terintegrasi dengan <span className="font-semibold text-[#0F4C81]">Platform Digital Terpadu DPUPR Kab. Garut</span>
            </p>
          </StaggerItem>
        </StaggerGroup>
      </motion.div>
    </div>
  );
}
