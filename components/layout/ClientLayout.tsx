'use client';

import React, { useEffect, useState } from 'react';
import type { Session } from 'next-auth';
import { usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { useSidebar } from '@/hooks/useSidebar';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { SessionProvider } from 'next-auth/react';
import { MotionProvider } from '@/components/motion/MotionProvider';
import { MotionPageContainer } from '@/components/motion/MotionPrimitives';
import { cn } from '@/lib/utils';

async function fetchInitialSessionSafely(signal: AbortSignal): Promise<Session | null> {
  const maxAttempts = 3;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (signal.aborted) return null;
    try {
      const res = await fetch('/api/auth/session', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal,
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.includes('application/json')) {
        const text = await res.text();
        if (!text.trim()) return null;
        return JSON.parse(text) as Session | null;
      }
    } catch {
      if (signal.aborted) return null;
    }
    if (attempt < maxAttempts - 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 450 * (attempt + 1)));
    }
  }
  return null;
}

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const { isCollapsed } = useSidebar();
  const pathname = usePathname();
  const [bootSession, setBootSession] = useState<Session | null | undefined>(undefined);

  const isLoginPage = pathname === '/login' || pathname.startsWith('/login/');
  const isGuestMeeting = pathname.startsWith('/puri-meet/guest/');
  const isPublicSurvey = pathname === '/spms/survei' || pathname.startsWith('/spms/survei/');
  const isPublicPortal = pathname === '/publik' || pathname.startsWith('/publik/');
  const isPublicAssetPassport = pathname.startsWith('/aset/');
  const isCommandCenter = pathname === '/command-center' || pathname.startsWith('/command-center/');
  const isPublicNoAuth = isGuestMeeting || isPublicSurvey || isPublicPortal || isPublicAssetPassport;

  useEffect(() => {
    if (isPublicNoAuth) return;
    const controller = new AbortController();
    void fetchInitialSessionSafely(controller.signal).then((session) => {
      if (!controller.signal.aborted) {
        setBootSession(session);
      }
    });
    return () => controller.abort();
  }, [isPublicNoAuth]);

  if (isPublicSurvey) {
    return (
      <MotionProvider>
        <main className="w-full min-h-screen dashboard-bg text-slate-900 flex flex-col py-10 px-4 md:px-8 overflow-y-auto">
          {children}
        </main>
      </MotionProvider>
    );
  }

  if (isGuestMeeting) {
    return (
      <MotionProvider>
        <main className="w-full h-screen bg-slate-950 text-white overflow-hidden">
          {children}
        </main>
      </MotionProvider>
    );
  }

  if (isPublicPortal || isPublicAssetPassport) {
    return (
      <MotionProvider>
        <main className="w-full min-h-screen bg-[#071326] text-slate-100 overflow-y-auto">
          {children}
        </main>
      </MotionProvider>
    );
  }

  if (bootSession === undefined) {
    return (
      <MotionProvider>
        <div
          className={cn(
            'flex min-h-screen items-center justify-center',
            isCommandCenter ? 'bg-[#070D19] text-slate-200' : 'bg-gray-50/50 text-gray-500'
          )}
        >
          <div className="flex flex-col items-center gap-3">
            <Loader2
              className={cn(
                'h-9 w-9 animate-spin',
                isCommandCenter ? 'text-[#F4B400]' : 'text-garut-blue'
              )}
            />
            <p className="text-sm font-medium">Memuat sesi Anda...</p>
          </div>
        </div>
      </MotionProvider>
    );
  }

  if (isLoginPage || isCommandCenter) {
    return (
      <MotionProvider>
        <SessionProvider
          session={bootSession}
          basePath="/api/auth"
          refetchOnWindowFocus={false}
        >
          {isLoginPage ? (
            <AuthGuard>
              <main className="w-full min-h-screen dashboard-bg text-slate-900">
                {children}
              </main>
            </AuthGuard>
          ) : (
            <AuthGuard>
              <div className="w-full min-h-screen bg-[#070D19] text-slate-100">
                {children}
              </div>
            </AuthGuard>
          )}
        </SessionProvider>
      </MotionProvider>
    );
  }

  return (
    <MotionProvider>
      <SessionProvider
        session={bootSession}
        basePath="/api/auth"
        refetchOnWindowFocus={false}
      >
        <AuthGuard>
          <Sidebar />
          <div
            className={cn(
              'flex flex-col min-h-screen transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dashboard-bg',
              isCollapsed ? 'md:pl-[76px]' : 'md:pl-[252px]'
            )}
          >
            <Topbar />
            <main className="flex-1 px-4 py-5 md:px-6 md:py-6">
              <MotionPageContainer key={pathname} variant="fadeUp">
                {children}
              </MotionPageContainer>
            </main>
          </div>
        </AuthGuard>
      </SessionProvider>
    </MotionProvider>
  );
}
