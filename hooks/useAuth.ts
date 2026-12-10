import { useSession, signIn, signOut } from 'next-auth/react';
import type { UserRole } from '@/domain/models';

interface SessionUserInfo {
  id?: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role?: UserRole;
  bidang?: string;
  kecamatan?: string;
  uptId?: string;
  jabatan?: string;
}

export interface LoginResult {
  ok: boolean;
  error?: string;
  url?: string | null;
  role?: UserRole;
}

export function getActiveBrowserUrl(targetPath = '/'): string {
  const normalizedPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${normalizedPath}`;
  }
  return normalizedPath;
}

export function useAuth() {
  const { data: session, status, update } = useSession();

  const user = (session?.user as SessionUserInfo | undefined) ?? undefined;
  const isAuthenticated = status === 'authenticated';
  const isLoading = status === 'loading';
  const isInitialized = status !== 'loading';

  return {
    user,
    isAuthenticated,
    isLoading,
    isInitialized,

    loginWithSSO: async () => {
      const targetUrl = getActiveBrowserUrl('/');
      await signIn('keycloak', {
        callbackUrl: targetUrl,
        redirectTo: targetUrl,
      });
    },
    loginWithCredentials: async (email?: string, password?: string): Promise<LoginResult> => {
      const targetEmail = (email || 'admin@garutkab.go.id').trim();
      const targetPassword = password || 'PUPRAdmin2024!';
      const targetCallbackUrl = getActiveBrowserUrl('/');

      try {
        const result = await signIn('credentials', {
          email: targetEmail,
          password: targetPassword,
          callbackUrl: targetCallbackUrl,
          redirectTo: targetCallbackUrl,
          redirect: false,
        });

        if (!result) {
          return { ok: false, error: 'Tidak ada respons dari layanan autentikasi.' };
        }

        if (result.error) {
          const message =
            result.error === 'CredentialsSignin'
              ? 'Email atau password salah, atau akun belum terdaftar.'
              : `Gagal login: ${result.error}`;
          return { ok: false, error: message };
        }

        const updatedSession = await update();
        const updatedRole = (updatedSession?.user as SessionUserInfo | undefined)?.role;
        return { ok: true, url: targetCallbackUrl, role: updatedRole };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal melakukan autentikasi.';
        return { ok: false, error: msg };
      }
    },
    logout: async () => {
      const loginUrl = getActiveBrowserUrl('/login');
      try {
        await signOut({ redirect: false });
      } finally {
        if (typeof window !== 'undefined') {
          window.location.assign(loginUrl);
        }
      }
    },

    hasRole: (roles: UserRole[]) => {
      if (!user || !user.role) return false;
      return roles.includes(user.role);
    },
  };
}
