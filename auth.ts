import { createClient, type User as SupabaseUser } from "@supabase/supabase-js";
import NextAuth, { type NextAuthConfig } from "next-auth";
import KeycloakProvider from "next-auth/providers/keycloak";
import CredentialsProvider from "next-auth/providers/credentials";

if (
  process.env.NODE_ENV === "production" &&
  (!process.env.AUTH_SECRET ||
    process.env.AUTH_SECRET.length < 32 ||
    /replace|example|changeme/i.test(process.env.AUTH_SECRET))
) {
  throw new Error("AUTH_SECRET production wajib berupa secret acak minimal 32 karakter, bukan nilai contoh.");
}

type AppRole = "super_admin" | "admin" | "operator" | "viewer";

function mapSupabaseRole(value: unknown): AppRole {
  const role = typeof value === "string" ? value.trim().toLowerCase().replace(/[_-]+/g, " ") : "";
  if (role === "super admin" || role === "superadmin" || role === "super admin pupr") return "super_admin";
  if (role === "kepala dinas" || role === "admin") return "admin";
  if (role === "kabid" || role === "kasi" || role === "operator") return "operator";
  return "viewer";
}

function createSupabaseAuthClient(accessToken?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !/^https:\/\/[^/]+\.supabase\.co\/?$/.test(url)) {
    throw new Error("Konfigurasi URL atau public key Supabase tidak valid.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(accessToken ? { global: { headers: { Authorization: `Bearer ${accessToken}` } } } : {}),
  });
}

async function resolveSupabaseUser(input: { email?: string; password?: string; accessToken?: string }) {
  const supabase = createSupabaseAuthClient(input.accessToken);
  let authUser: SupabaseUser | null = null;

  if (input.accessToken) {
    const { data, error } = await supabase.auth.getUser(input.accessToken);
    if (error || !data.user) return null;
    authUser = data.user;
  } else {
    const email = input.email?.trim().toLowerCase();
    const password = input.password || "";
    if (!email || !password) return null;
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) return null;
    authUser = data.user;
  }

  // Role selalu dibaca dari profiles milik pengguna yang sudah terautentikasi.
  // Tidak menggunakan user_roles karena nilainya tidak konsisten pada project ini.
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id,email,full_name,role,department")
    .eq("id", authUser.id)
    .maybeSingle();

  if (profileError || !profile) return null;

  return {
    id: authUser.id,
    email: authUser.email || profile.email || "",
    name: profile.full_name || authUser.user_metadata?.full_name || authUser.email || "Pengguna PUPR",
    role: mapSupabaseRole(profile.role),
    bidang: profile.department || undefined,
  };
}

const providers: NextAuthConfig["providers"] = [];
const keycloakValues = [
  process.env.AUTH_KEYCLOAK_ID,
  process.env.AUTH_KEYCLOAK_SECRET,
  process.env.AUTH_KEYCLOAK_ISSUER,
];
const keycloakConfigured = keycloakValues.every(
  (value) => Boolean(value) && !/(your_|replace|example|changeme)/i.test(value || "")
);

if (keycloakConfigured) {
  providers.push(KeycloakProvider({
    clientId: process.env.AUTH_KEYCLOAK_ID!,
    clientSecret: process.env.AUTH_KEYCLOAK_SECRET!,
    issuer: process.env.AUTH_KEYCLOAK_ISSUER!,
  }));
}

providers.push(
  CredentialsProvider({
    id: "credentials",
    name: "Supabase Email",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      try {
        if (typeof credentials?.email !== "string" || typeof credentials?.password !== "string") return null;
        return await resolveSupabaseUser({ email: credentials.email, password: credentials.password });
      } catch (error) {
        console.error("Supabase email authentication failed:", error);
        return null;
      }
    },
  }),
  CredentialsProvider({
    id: "supabase-token",
    name: "Supabase OAuth",
    credentials: {
      accessToken: { label: "Supabase access token", type: "text" },
    },
    async authorize(credentials) {
      try {
        if (typeof credentials?.accessToken !== "string" || !credentials.accessToken) return null;
        return await resolveSupabaseUser({ accessToken: credentials.accessToken });
      } catch (error) {
        console.error("Supabase OAuth token verification failed:", error);
        return null;
      }
    },
  })
);

function resolveKeycloakRole(profile: unknown): AppRole {
  const claims = (profile || {}) as {
    role?: unknown;
    roles?: unknown;
    realm_access?: { roles?: unknown };
    resource_access?: Record<string, { roles?: unknown }>;
  };
  const clientRoles = claims.resource_access?.[process.env.AUTH_KEYCLOAK_ID || ""]?.roles;
  const roleValues = [
    claims.role,
    ...(Array.isArray(claims.roles) ? claims.roles : []),
    ...(Array.isArray(claims.realm_access?.roles) ? claims.realm_access.roles : []),
    ...(Array.isArray(clientRoles) ? clientRoles : []),
  ].filter((value): value is string => typeof value === "string")
    .map((value) => value.trim().toLowerCase());

  if (roleValues.includes("super_admin")) return "super_admin";
  if (roleValues.includes("admin")) return "admin";
  if (roleValues.includes("operator")) return "operator";
  return "viewer";
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers,
  callbacks: {
    async jwt({ token, user, profile }) {
      if (user) {
        token.id = user.id || token.sub;
        token.role = (user as any).role || resolveKeycloakRole(profile);
        token.bidang = (user as any).bidang || (profile as any)?.bidang || undefined;
        token.nip = (user as any).nip || (profile as any)?.nip || undefined;
        token.sipekaRole = (user as any).sipekaRole || (profile as any)?.sipeka_role || (profile as any)?.sipekaRole || undefined;
        token.sipekaUserId = (user as any).sipekaUserId || (profile as any)?.sipeka_user_id || (profile as any)?.sipekaUserId || undefined;
        token.sipekaInstansiNpsn = (user as any).sipekaInstansiNpsn || (profile as any)?.sipeka_instansi_npsn || (profile as any)?.sipekaInstansiNpsn || undefined;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id || token.sub) as string;
        (session.user as any).role = token.role || "viewer";
        (session.user as any).bidang = token.bidang || undefined;
        (session.user as any).nip = token.nip || undefined;
        (session.user as any).sipekaRole = token.sipekaRole || undefined;
        (session.user as any).sipekaUserId = token.sipekaUserId || undefined;
        (session.user as any).sipekaInstansiNpsn = token.sipekaInstansiNpsn || undefined;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) return url;
      try {
        const urlObj = new URL(url);
        if (urlObj.origin === new URL(baseUrl).origin) return url;
      } catch {
        // URL tidak valid akan diarahkan ke origin aplikasi.
      }
      return baseUrl;
    },
  },
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/login" },
  ...(process.env.AUTH_SECRET ? { secret: process.env.AUTH_SECRET } : {}),
  trustHost: true,
});
