"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";

export default function SupabaseOAuthCallbackPage() {
  const router = useRouter();
  const { completeSupabaseOAuth } = useAuth();
  const started = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const finishLogin = async () => {
      try {
        const code = new URLSearchParams(window.location.search).get("code");
        if (!code) throw new Error("Kode OAuth tidak ditemukan. Silakan ulangi login.");

        const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError || !data.session?.access_token) {
          throw exchangeError || new Error("Sesi Supabase tidak berhasil dibuat.");
        }

        await completeSupabaseOAuth(data.session.access_token);
        router.replace("/");
        router.refresh();
      } catch (callbackError) {
        setError(callbackError instanceof Error ? callbackError.message : "Verifikasi login Google gagal.");
      }
    };

    void finishLogin();
  }, [completeSupabaseOAuth, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F3F6F4] px-4">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xl">
        {error ? (
          <>
            <AlertCircle className="mx-auto h-9 w-9 text-rose-600" />
            <h1 className="mt-4 text-lg font-bold text-slate-900">Login Google belum berhasil</h1>
            <p role="alert" className="mt-2 text-sm text-slate-600">{error}</p>
            <button type="button" onClick={() => router.replace("/login")} className="mt-6 rounded-lg bg-[#123B63] px-5 py-2.5 text-sm font-semibold text-white">Kembali ke halaman login</button>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto h-9 w-9 animate-spin text-[#176B45]" />
            <h1 className="mt-4 text-lg font-bold text-slate-900">Memverifikasi akun PUPR-ID</h1>
            <p className="mt-2 text-sm text-slate-600">Mohon tunggu, sesi login Anda sedang diperiksa.</p>
          </>
        )}
      </section>
    </main>
  );
}
