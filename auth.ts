import NextAuth, { type NextAuthConfig } from "next-auth";
import KeycloakProvider from "next-auth/providers/keycloak";
import CredentialsProvider from "next-auth/providers/credentials";

const providers: NextAuthConfig["providers"] = [];
const keycloakConfigured = Boolean(process.env.AUTH_KEYCLOAK_ID && process.env.AUTH_KEYCLOAK_SECRET && process.env.AUTH_KEYCLOAK_ISSUER);

if (keycloakConfigured) {
  providers.push(KeycloakProvider({
    clientId: process.env.AUTH_KEYCLOAK_ID!,
    clientSecret: process.env.AUTH_KEYCLOAK_SECRET!,
    issuer: process.env.AUTH_KEYCLOAK_ISSUER!,
  }));
}

providers.push(CredentialsProvider({
  name: "Akun PUPR",
  credentials: {
    email: { label: "Email", type: "email" },
    password: { label: "Password", type: "password" },
  },
  async authorize(credentials) {
    const email = typeof credentials?.email === "string" ? credentials.email.trim() : "";
    const password = typeof credentials?.password === "string" ? credentials.password : "";
    if (!email || !password) return null;

    const adminEmail = process.env.GPSCC_ADMIN_EMAIL;
    const adminPassword = process.env.GPSCC_ADMIN_PASSWORD;
    if (adminEmail && adminPassword && email === adminEmail && password === adminPassword) {
      return { id: "gpscc-admin", name: "Administrator PUPR Garut", email: adminEmail, role: "super_admin", bidang: "SEKRETARIAT" } as any;
    }

    const operatorEmail = process.env.GPSCC_OPERATOR_EMAIL;
    const operatorPassword = process.env.GPSCC_OPERATOR_PASSWORD;
    if (operatorEmail && operatorPassword && email === operatorEmail && password === operatorPassword) {
      return { id: "gpscc-operator", name: "Operator PUPR Garut", email: operatorEmail, role: "operator", bidang: "BINA_MARGA" } as any;
    }

    return null;
  },
}));

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers,
  callbacks: {
    async jwt({ token, user, account }) {
      if (user) {
        token.id = user.id;
        token.role = (user as any).role || "viewer";
        token.bidang = (user as any).bidang || "SEKRETARIAT";
      }
      if (account?.access_token) token.accessToken = account.access_token;
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        (session.user as any).role = token.role || "viewer";
        (session.user as any).bidang = token.bidang || "SEKRETARIAT";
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
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  ...(process.env.AUTH_SECRET ? { secret: process.env.AUTH_SECRET } : {}),
  trustHost: true,
});
