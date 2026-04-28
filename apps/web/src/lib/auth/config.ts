import NextAuth from 'next-auth';
import MicrosoftEntraID from 'next-auth/providers/microsoft-entra-id';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import { getDb } from '@/lib/postgres/client';
import { loadSecrets } from '@/lib/secrets';
import { users, accounts, sessions, verificationTokens } from '@/lib/postgres/schema';

const allowedEmails = (process.env.AUTH_ALLOWED_EMAILS ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const { handlers, signIn, signOut, auth } = NextAuth(async () => {
  const secrets = await loadSecrets();
  const db = await getDb();
  return {
    adapter: DrizzleAdapter(db, {
      usersTable: users,
      accountsTable: accounts,
      sessionsTable: sessions,
      verificationTokensTable: verificationTokens,
    }),
    providers: [
      MicrosoftEntraID({
        clientId: process.env.AZURE_AD_CLIENT_ID ?? '',
        clientSecret: secrets.nextAuth.azureClientSecret,
        issuer: `https://login.microsoftonline.com/${secrets.fabric.tenantId}/v2.0`,
      }),
    ],
    secret: secrets.nextAuth.secret,
    session: { strategy: 'database', maxAge: 7 * 24 * 60 * 60 },
    callbacks: {
      async signIn({ user }) {
        if (!user.email) return false;
        if (allowedEmails.length === 0) return false;
        return allowedEmails.includes(user.email.toLowerCase());
      },
      async session({ session, user }) {
        if (session.user && user) {
          (session.user as { id?: string }).id = user.id;
        }
        return session;
      },
    },
    pages: { signIn: '/sign-in', error: '/sign-in' },
  };
});
