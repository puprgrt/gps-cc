import { timingSafeEqual } from "node:crypto";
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

const providers: NextAuthConfig["providers"] = [];
const keycloakValues = [
  process.env.AUTH_KEYCLOAK_ID,
  process.env.AUTH_KEYCLOAK_SECRET,
  process.env.AUTH_KEYCLOAK_ISSUER,
];
const keycloakConfigured = keycloakValues.every(
  (value) => Boolean(value) && !/(your_|replace|example|changeme)/i.test(value || '')
);

if (keycloakConfigured) {
  providers.push(KeycloakProvider({
    clientId: process.env.AUTH_KEYCLOAK_ID!,
    clientSecret: process.env.AUTH_KEYCLOAK_SECRET!,
    issuer: process.env.AUTH_KEYCLOAK_ISSUER!,
  }));
}

function safeSecretEqual(candidate: string, expected: string): boolean {
  const candidateBuffer = Buffer.from(candidate, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  return candidateBuffer.length === expectedBuffer.length &&
    timingSafeEqual(candidateBuffer, expectedBuffer);
}

function resolveKeycloakRole(profile: unknown): "super_admin" | "admin" | "operator" | "viewer" {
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

providers.push(CredentialsProvider({
  name: "Akun PUPR",
  credentials: {
    email: { label: "Email", type: "email" },
    password: { label: "Password", type: "password" },
  },
  async authorize(credentials) {
    const email = typeof credentials?.email === "string"
      ? credentials.email.trim().toLowerCase()
      : "";
    const password = typeof credentials?.password === "string" ? credentials.password : "";
    if (!email || password.length < 12 || /replace|example|changeme/i.test(password)) return null;

    const adminEmail = process.env.GPSCC_ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.GPSCC_ADMIN_PASSWORD;
    if (
      adminEmail && adminPassword && email === adminEmail &&
      safeSecretEqual(password, adminPassword)
    ) {
      return {
        id: "gpscc-admin",
        name: "Administrator PUPR Garut",
        email: adminEmail,
        role: "super_admin",
        bidang: "SEKRETARIAT",
      } as any;
    }

    const operatorEmail = process.env.GPSCC_OPERATOR_EMAIL?.trim().toLowerCase();
    const operatorPassword = process.env.GPSCC_OPERATOR_PASSWORD;
    if (
      operatorEmail && operatorPassword && email === operatorEmail &&
      safeSecretEqual(password, operatorPassword)
    ) {
      return {
        id: "gpscc-operator",
        name: "Operator PUPR Garut",
        email: operatorEmail,
        role: "operator",
        bidang: "BINA_MARGA",
      } as any;
    }

    return null;
  },
}));

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers,
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (user) {
        token.id = user.id || token.sub;
        token.role = (user as any).role || resolveKeycloakRole(profile);
        token.bidang = (user as any).bidang || (profile as any)?.bidang || undefined;
        token.nip = (user as any).nip || (profile as any)?.nip || undefined;
        token.sipekaRole = (user as any).sipekaRole || (profile as any)?.sipeka_role || (profile as any)?.sipekaRole || undefined;
        token.sipekaUserId = (user as any).sipekaUserId || (profile as any)?.sipeka_user_id || (profile as any)?.sipekaUserId || undefined;
        token.sipekaInstansiNpsn = (user as any).sipekaInstansiNpsn || (profile as any)?.sipeka_instansi_npsn || (profile as any)?.sipekaInstansiNpsn || undefined;
      }
      if (account?.access_token) token.accessToken = account.access_token;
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
        if (token.accessToken) (session as any).accessToken = token.accessToken;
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
