import "server-only";

/**
 * Optional sign-up allowlist: ALLOWED_EMAILS, comma-separated, compared
 * case-insensitively. Empty or unset means anyone with a verified Google
 * account may sign in and gets their own workspace.
 */
export function allowedEmails(): Set<string> {
  return new Set(
    (process.env.ALLOWED_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAllowed(email: string | undefined | null): boolean {
  if (!email) return false;
  const list = allowedEmails();
  return list.size === 0 || list.has(email.trim().toLowerCase());
}

/** The claims every session must carry: a verified email that may sign in. */
export function canSignIn(claims: { email?: string; email_verified?: boolean }): boolean {
  return claims.email_verified === true && isAllowed(claims.email);
}
