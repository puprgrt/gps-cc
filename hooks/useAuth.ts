import { useSession, signIn, signOut } from "next-auth/react";
import { supabase } from "@/lib/supabase";
import { UserRole } from "@/domain/models";

export function useAuth() {
  const { data: session, status } = useSession();
  const user = session?.user as any;
  const isAuthenticated = status === "authenticated";
  const isLoading = status === "loading";
  const isInitialized = status !== "loading";

  return {
    user,
    isAuthenticated,
    isLoading,
    isInitialized,

    // Google OAuth dijalankan oleh Supabase agar identitas tetap berada di Auth project PUPR-ID.
    loginWithSSO: async () => {
      const redirectTo = `${window.location.origin}/auth/callback`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo, queryParams: { prompt: "select_account" } },
      });
      if (error) throw error;
    },

    loginWithCredentials: async (email: string, password: string) => {
      if (!email.trim() || !password) {
        throw new Error("Email dan kata sandi wajib diisi.");
      }
      const result = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
        callbackUrl: "/",
      });
      if (!result || result.error) {
        throw new Error("Email atau kata sandi tidak valid, atau profil akun belum tersedia.");
      }
    },

    completeSupabaseOAuth: async (accessToken: string) => {
      const result = await signIn("supabase-token", {
        accessToken,
        redirect: false,
        callbackUrl: "/",
      });
      if (!result || result.error) {
        throw new Error("Sesi Google tidak dapat diverifikasi atau profil akun tidak ditemukan.");
      }
    },

    logout: async () => {
      await supabase.auth.signOut();
      await signOut({ callbackUrl: "/login" });
    },

    hasRole: (roles: UserRole[]) => {
      if (!user || !user.role) return false;
      return roles.includes(user.role as UserRole);
    },
  };
}
