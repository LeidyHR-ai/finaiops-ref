const adminEmails = (process.env.AUTH_ADMIN_EMAILS ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  if (adminEmails.length === 0) return false;
  return adminEmails.includes(email.trim().toLowerCase());
}
