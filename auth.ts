import NextAuth from "next-auth";
import KeycloakProvider from "next-auth/providers/keycloak";
import CredentialsProvider from "next-auth/providers/credentials";
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { authRequestOriginStorage } from "@/lib/authOriginContext";
import { findUptByEmail, findUptByKecamatanOrLocation } from "@/constants/uptCatalog";
import type { UserRole, BidangPUPR, UptForwardingSettings, UptWhatsAppContact } from "@/domain/models";
import type { BidangForwardingSettings, BidangWhatsAppContact } from "@/domain/whatsappIntegration";

interface AuthenticatedAppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  bidang: string;
  kecamatan?: string;
  uptId?: string;
  jabatan: string;
}

const VALID_BIDANG_SET = new Set<BidangPUPR>([
  "BINA_MARGA",
  "SDA",
  "BANGUNAN_GEDUNG",
  "PENATAAN_RUANG",
  "AMPL",
  "JASA_KONSTRUKSI",
  "SEKRETARIAT",
]);

function resolveSafeUrl(rawUrl: string | undefined, fallback: string): string {
  const cleaned = (rawUrl || "").trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return fallback;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString().replace(/\/$/, "");
    }
  } catch {
    // Fallback when URL env is malformed
  }
  return fallback;
}

export function resolveSafeRedirectUrl(
  url: string,
  baseUrl: string,
  activeRequestOrigin?: string
): string {
  const resolvedBase = resolveSafeUrl(baseUrl, "http://localhost:3000");
  const resolvedActive = resolveSafeUrl(
    activeRequestOrigin ?? authRequestOriginStorage.getStore(),
    ""
  );
  const safeBase = resolvedActive || resolvedBase;

  if (!url) return safeBase;

  if (url.startsWith("/") && !url.startsWith("//")) {
    try {
      return new URL(url, safeBase).toString();
    } catch {
      return safeBase;
    }
  }

  try {
    const urlObj = new URL(url);
    const activeBaseObj = new URL(safeBase);
    const fallbackBaseObj = new URL(resolvedBase);

    if (
      urlObj.origin === activeBaseObj.origin ||
      urlObj.host === activeBaseObj.host ||
      urlObj.origin === fallbackBaseObj.origin ||
      urlObj.host === fallbackBaseObj.host
    ) {
      // Rewrite host to active browser origin when internal server baseUrl was 0.0.0.0/localhost behind proxy
      if (resolvedActive && urlObj.origin !== activeBaseObj.origin) {
        return new URL(`${urlObj.pathname}${urlObj.search}${urlObj.hash}`, activeBaseObj.origin).toString();
      }
      return urlObj.toString();
    }
  } catch {
    // Ignore invalid external URLs
  }

  return safeBase;
}

export function normalizeAppRole(rawRole?: unknown): UserRole {
  const normalized = String(rawRole || "").trim().toLowerCase();
  if (normalized === "super admin" || normalized === "super_admin" || normalized === "superadmin") {
    return "super_admin";
  }
  if (normalized === "kepala dinas" || normalized === "kepala_dinas" || normalized === "kadis") {
    return "kepala_dinas";
  }
  if (
    normalized === "sekretaris dinas" ||
    normalized === "sekretaris_dinas" ||
    normalized === "sekdis"
  ) {
    return "sekretaris_dinas";
  }
  if (
    normalized === "admin" ||
    normalized === "kabid" ||
    normalized === "kadis_pupr" ||
    normalized === "kabid_bg"
  ) {
    return "admin";
  }
  if (
    normalized === "bidang" ||
    normalized === "admin bidang" ||
    normalized === "role bidang" ||
    normalized.startsWith("bidang ")
  ) {
    return "bidang";
  }
  if (
    normalized === "upt" ||
    normalized === "upt pupr" ||
    normalized === "admin upt" ||
    normalized === "pic upt" ||
    normalized.startsWith("upt ")
  ) {
    return "upt";
  }
  if (
    normalized === "operator" ||
    normalized === "kasi" ||
    normalized === "subkoordinator" ||
    normalized === "tim_teknis"
  ) {
    return "operator";
  }
  return "viewer";
}

function findBidangContactByEmail(email: string): BidangWhatsAppContact | null {
  try {
    const settingsPath = path.join(process.cwd(), "server/data/bidang_forwarding_settings.json");
    if (!fs.existsSync(settingsPath)) return null;
    const raw = fs.readFileSync(settingsPath, "utf8");
    const parsed = JSON.parse(raw) as BidangForwardingSettings;
    const contacts = parsed?.contacts || {};
    const targetEmail = email.trim().toLowerCase();

    for (const contact of Object.values(contacts)) {
      if (contact?.email && contact.email.trim().toLowerCase() === targetEmail) {
        return contact;
      }
    }
  } catch {
    // Ignore read/parse errors and continue with Supabase profile metadata
  }
  return null;
}

function findUptContactByEmailOrDept(
  email: string,
  dept?: unknown
): { uptId: string; kecamatan: string; namaUpt: string; namaPejabat: string; jabatan: string } | null {
  const targetEmail = email.trim().toLowerCase();
  try {
    const settingsPath = path.join(process.cwd(), "server/data/upt_forwarding_settings.json");
    if (fs.existsSync(settingsPath)) {
      const parsed = JSON.parse(fs.readFileSync(settingsPath, "utf8")) as UptForwardingSettings;
      const contacts = Object.values(parsed?.contacts || {}) as UptWhatsAppContact[];
      const byEmail = contacts.find((c) => c?.email && c.email.trim().toLowerCase() === targetEmail);
      if (byEmail) {
        return {
          uptId: byEmail.uptId,
          kecamatan: byEmail.kecamatan,
          namaUpt: byEmail.namaUpt,
          namaPejabat: byEmail.namaPejabat,
          jabatan: byEmail.jabatan,
        };
      }
    }
  } catch {
    // Fallback to static UPT catalog below
  }

  const meta =
    findUptByEmail(targetEmail) ||
    (typeof dept === "string" && dept.trim() ? findUptByKecamatanOrLocation(dept, dept) : null);

  if (!meta) return null;
  return {
    uptId: meta.uptId,
    kecamatan: meta.kecamatan,
    namaUpt: meta.namaUpt,
    namaPejabat: `PIC ${meta.namaUpt}`,
    jabatan: `Koordinator Lapangan ${meta.namaUpt}`,
  };
}

function normalizeBidangCode(rawBidang?: unknown): BidangPUPR {
  const candidate = String(rawBidang || "").trim().toUpperCase() as BidangPUPR;
  if (VALID_BIDANG_SET.has(candidate)) {
    return candidate;
  }
  return "SEKRETARIAT";
}

async function authenticateWithSupabase(
  email: string,
  password: string
): Promise<AuthenticatedAppUser | null> {
  const supabaseUrl = resolveSafeUrl(process.env.NEXT_PUBLIC_SUPABASE_URL, "");
  const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  const supabaseAuthClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await supabaseAuthClient.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data?.user) {
    return null;
  }

  const authUser = data.user;
  const bidangContact = findBidangContactByEmail(email);
  const uptByEmail = findUptContactByEmailOrDept(email);

  let profileRole: unknown = authUser.app_metadata?.role ?? authUser.user_metadata?.role;
  let fullName: string =
    (typeof authUser.user_metadata?.full_name === "string" && authUser.user_metadata.full_name) ||
    (typeof authUser.user_metadata?.name === "string" && authUser.user_metadata.name) ||
    "";
  let bidang: unknown =
    bidangContact?.bidang ||
    authUser.app_metadata?.bidang ||
    authUser.user_metadata?.bidang ||
    "SEKRETARIAT";
  let rawDept: unknown =
    authUser.app_metadata?.kecamatan ||
    authUser.user_metadata?.kecamatan ||
    "";
  let rawRoleLabel =
    typeof profileRole === "string"
      ? profileRole
      : bidangContact
        ? "Bidang"
        : uptByEmail
          ? "UPT"
          : "Pengguna Terdaftar";

  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (serviceRoleKey) {
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role, full_name, department")
      .eq("id", authUser.id)
      .maybeSingle();

    if (profile) {
      if (profile.role) {
        profileRole = profile.role;
        rawRoleLabel = String(profile.role);
      }
      if (profile.full_name) {
        fullName = String(profile.full_name);
      }
      if (profile.department) {
        rawDept = String(profile.department);
        if (!bidangContact && !uptByEmail) {
          bidang = String(profile.department);
        }
      }
    }
  }

  let mappedRole = normalizeAppRole(profileRole);
  const uptContact = uptByEmail || (mappedRole === "upt" ? findUptContactByEmailOrDept(email, rawDept) : null);

  if (bidangContact && mappedRole !== "super_admin" && mappedRole !== "admin") {
    mappedRole = "bidang";
  } else if (uptContact && mappedRole !== "super_admin" && mappedRole !== "admin") {
    mappedRole = "upt";
  }

  const resolvedBidang = mappedRole === "upt" ? "UPT" : normalizeBidangCode(bidang);
  const resolvedName =
    fullName ||
    bidangContact?.namaPejabat ||
    bidangContact?.namaBidang ||
    uptContact?.namaPejabat ||
    uptContact?.namaUpt ||
    (mappedRole === "super_admin" ? "Super Admin PUPR Garut" : authUser.email || "User PUPR");

  return {
    id: authUser.id,
    name: resolvedName,
    email: authUser.email || email,
    role: mappedRole,
    bidang: resolvedBidang,
    kecamatan: uptContact?.kecamatan || undefined,
    uptId: uptContact?.uptId || undefined,
    jabatan: bidangContact?.jabatan || uptContact?.jabatan || rawRoleLabel,
  };
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    KeycloakProvider({
      clientId: process.env.AUTH_KEYCLOAK_ID || "gps-cc-client",
      clientSecret: process.env.AUTH_KEYCLOAK_SECRET || "placeholder-secret",
      issuer: resolveSafeUrl(process.env.AUTH_KEYCLOAK_ISSUER, "https://placeholder-keycloak.local"),
    }),
    CredentialsProvider({
      name: "Akun PUPR",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = typeof credentials?.email === "string" ? credentials.email.trim().toLowerCase() : "";
        const password = typeof credentials?.password === "string" ? credentials.password : "";

        if (!email || !password) {
          return null;
        }

        // 1. Akun operasional bawaan untuk pengujian & fallback lokal
        if (
          (email === "admin@garutkab.go.id" || email === "admin@pupr.garutkab.go.id") &&
          (password === "PUPRAdmin2024!" || password === "puprgarut2026")
        ) {
          return {
            id: "usr-admin-01",
            name: "Super Admin PUPR Garut",
            email: "admin@garutkab.go.id",
            role: "super_admin" as UserRole,
            bidang: "SEKRETARIAT",
            jabatan: "Kepala Bidang TIK PUPR",
          };
        }

        if (email === "operator@pupr.garutkab.go.id" && password === "Operator2026!") {
          return {
            id: "usr-operator-01",
            name: "Operator TIK PUPR Garut",
            email: "operator@pupr.garutkab.go.id",
            role: "operator" as UserRole,
            bidang: "BINA_MARGA",
            jabatan: "Operator Laporan Warga",
          };
        }

        if (email === "kadis.pupr@gps.cc" && password === "Kadis2026!") {
          return {
            id: "usr-kadis-01",
            name: "Kepala Dinas PUPR Garut",
            email: "kadis.pupr@gps.cc",
            role: "kepala_dinas" as UserRole,
            bidang: "SEKRETARIAT",
            jabatan: "Kepala Dinas PUPR",
          };
        }

        if (email === "sekdis.pupr@gps.cc" && password === "Sekdis2026!") {
          return {
            id: "usr-sekdis-01",
            name: "Sekretaris Dinas PUPR Garut",
            email: "sekdis.pupr@gps.cc",
            role: "sekretaris_dinas" as UserRole,
            bidang: "SEKRETARIAT",
            jabatan: "Sekretaris Dinas PUPR",
          };
        }

        const bidangDemoMap: Record<string, { id: string; name: string; bidang: BidangPUPR; jabatan: string }> = {
          "bid.bm@gps.cc": { id: "usr-bid-bm", name: "Kabid Bina Marga", bidang: "BINA_MARGA", jabatan: "Kepala Bidang Bina Marga" },
          "bid.sda@gps.cc": { id: "usr-bid-sda", name: "Kabid Sumber Daya Air", bidang: "SDA", jabatan: "Kepala Bidang SDA" },
          "bid.bg@gps.cc": { id: "usr-bid-bg", name: "Kabid Bangunan Gedung", bidang: "BANGUNAN_GEDUNG", jabatan: "Kepala Bidang Bangunan Gedung" },
          "bid.ampl@gps.cc": { id: "usr-bid-ampl", name: "Kabid AMPL", bidang: "AMPL", jabatan: "Kepala Bidang AMPL" },
        };
        if (bidangDemoMap[email] && password === "Bidang2026!") {
          const entry = bidangDemoMap[email];
          return {
            id: entry.id,
            name: entry.name,
            email,
            role: "bidang" as UserRole,
            bidang: entry.bidang,
            jabatan: entry.jabatan,
          };
        }

        const uptDemoMap: Record<string, { id: string; name: string; kecamatan: string; uptId: string }> = {
          "upt.garutkota@gps.cc": { id: "usr-upt-garutkota", name: "PIC UPT Garut Kota", kecamatan: "Garut Kota", uptId: "garut-kota" },
          "upt.cikajang@gps.cc": { id: "usr-upt-cikajang", name: "PIC UPT Cikajang", kecamatan: "Cikajang", uptId: "cikajang" },
        };
        if (uptDemoMap[email] && password === "Upt2026!") {
          const entry = uptDemoMap[email];
          return {
            id: entry.id,
            name: entry.name,
            email,
            role: "upt" as UserRole,
            bidang: "UPT",
            kecamatan: entry.kecamatan,
            uptId: entry.uptId,
            jabatan: `Koordinator ${entry.name}`,
          };
        }

        // 2. Autentikasi akun terdaftar di Supabase Auth + sinkronisasi 7 Bidang
        return authenticateWithSupabase(email, password);
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, account }) {
      if (user) {
        const appUser = user as Partial<AuthenticatedAppUser>;
        token.id = user.id;
        token.role = appUser.role || "viewer";
        token.bidang = appUser.bidang || "SEKRETARIAT";
        token.kecamatan = appUser.kecamatan || "";
        token.uptId = appUser.uptId || "";
        token.jabatan = appUser.jabatan || "";
      }
      if (account) {
        token.accessToken = account.access_token || "cred-access-token";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id || "");
        const sessionUser = session.user as unknown as Record<string, unknown>;
        sessionUser.role = (token.role as UserRole) || "viewer";
        sessionUser.bidang = (token.bidang as string) || "SEKRETARIAT";
        sessionUser.kecamatan = (token.kecamatan as string) || "";
        sessionUser.uptId = (token.uptId as string) || "";
        sessionUser.jabatan = (token.jabatan as string) || "";
        (session as unknown as Record<string, unknown>).accessToken = token.accessToken;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      return resolveSafeRedirectUrl(url, baseUrl);
    },
  },
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: "/login",
  },
  secret: process.env.AUTH_SECRET || "pupr-garut-default-secret-key-2026",
  trustHost: true,
});
