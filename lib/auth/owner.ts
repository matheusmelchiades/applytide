import "server-only";

/** The one Google account allowed in. Compared case-insensitively. */
export function ownerEmail(): string | null {
  return process.env.OWNER_EMAIL?.trim().toLowerCase() || null;
}

export function isOwner(email: string | undefined | null): boolean {
  const owner = ownerEmail();
  return Boolean(owner && email && email.trim().toLowerCase() === owner);
}
