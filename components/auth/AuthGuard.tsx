"use client";

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import type { UserRole } from '@/domain/models';
import { Loader2 } from 'lucide-react';

interface AuthGuardProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export function AuthGuard({ children, allowedRoles }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isInitialized } = useAuth();

  useEffect(() => {
    // Tunggu sampai auth diinisialisasi
    if (!isInitialized) return;

    // Jika tidak login dan bukan di halaman login, redirect ke login
    if (!isAuthenticated && pathname !== '/login') {
      router.replace('/login');
      return;
    }

    // Jika sudah login dan mencoba akses halaman login, arahkan sesuai role
    if (isAuthenticated && pathname === '/login') {
      if (user?.role === 'kepala_dinas' || user?.role === 'sekretaris_dinas') {
        router.replace('/pimpinan');
      } else if (user?.role === 'upt') {
        router.replace('/upt');
      } else if (user?.role === 'bidang') {
        router.replace('/bidang');
      } else {
        router.replace('/');
      }
      return;
    }

    // Akun role 'upt' hanya mengakses Portal Dashboard UPT (/upt) atau Command Center (/command-center)
    if (
      isAuthenticated &&
      user?.role === 'upt' &&
      !pathname.startsWith('/upt') &&
      !pathname.startsWith('/command-center')
    ) {
      router.replace('/upt');
      return;
    }

    // Pengecekan Role (RBAC)
    if (isAuthenticated && user && allowedRoles && allowedRoles.length > 0) {
      if (!user.role || !allowedRoles.includes(user.role)) {
        router.push(user.role === 'upt' ? '/upt' : '/');
      }
    }
  }, [isInitialized, isAuthenticated, user, router, pathname, allowedRoles]);

  // Tampilkan loading spinner saat inisialisasi awal
  if (!isInitialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50/50">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-garut-blue" />
          <p className="text-sm font-medium text-gray-500">Memuat sesi Anda...</p>
        </div>
      </div>
    );
  }

  // Mencegah flash konten yang dilindungi sebelum redirect bekerja
  if (!isAuthenticated && pathname !== '/login') {
    return null;
  }

  return <>{children}</>;
}
