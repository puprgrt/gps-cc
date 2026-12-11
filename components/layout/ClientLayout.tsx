'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { useSidebar } from '@/hooks/useSidebar';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { SessionProvider } from 'next-auth/react';
import { cn } from '@/lib/utils';

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const { isCollapsed } = useSidebar();
  const pathname = usePathname();

  const isLoginPage = pathname === '/login' || pathname.startsWith('/login/');
  const isGuestMeeting = pathname.startsWith('/puri-meet/guest/');
  const isPublicSurvey = pathname === '/spms/survei' || pathname.startsWith('/spms/survei/');
  const isCommandCenter = pathname === '/command-center' || pathname.startsWith('/command-center/');

  if (isLoginPage || isGuestMeeting || isPublicSurvey || isCommandCenter) {
    return (
      <SessionProvider>
        {isLoginPage ? (
          <AuthGuard>
            <main className="w-full min-h-screen dashboard-bg text-slate-900">
              {children}
            </main>
          </AuthGuard>
        ) : isPublicSurvey ? (
          <main className="w-full min-h-screen dashboard-bg text-slate-900 flex flex-col py-10 px-4 md:px-8 overflow-y-auto">
            {children}
          </main>
        ) : isCommandCenter ? (
          <AuthGuard>
            <main className="w-full min-h-screen overflow-hidden bg-[#071525] text-slate-100">
              {children}
            </main>
          </AuthGuard>
        ) : (
          <main className="w-full h-screen bg-slate-950 text-white overflow-hidden">
            {children}
          </main>
        )}
      </SessionProvider>
    );
  }

  return (
    <SessionProvider>
      <AuthGuard>
        <Sidebar />
        <div
          className={cn(
            'flex flex-col min-h-screen transition-all duration-300 ease-in-out dashboard-bg',
            isCollapsed ? 'md:pl-[76px]' : 'md:pl-[252px]'
          )}
        >
          <Topbar />
          <main className="flex-1 px-4 py-5 md:px-6 md:py-6">
            {children}
          </main>
        </div>
      </AuthGuard>
    </SessionProvider>
  );
}
