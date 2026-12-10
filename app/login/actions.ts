"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminAuth } from "@/lib/firestore";
import { isOwner, ownerEmail } from "@/lib/auth/owner";
import { SESSION_COOKIE, SESSION_MAX_AGE_MS } from "@/lib/auth/session";

export type SignInResult = { ok: true } | { ok: false; reason: "denied"; email: string } | { ok: false; reason: "error" };

/** Max age of the Google sign-in that may become a session cookie. */
const RECENT_SIGN_IN_S = 5 * 60;

/**
 * Exchange a fresh Firebase ID token for an httpOnly session cookie.
 * Only OWNER_EMAIL gets a cookie; everyone else gets "denied" and nothing is set.
 */
export async function signIn(idToken: string): Promise<SignInResult> {
  if (typeof idToken !== "string" || idToken.length > 8192) return { ok: false, reason: "error" };
  if (!ownerEmail()) {
    console.error("sign-in refused: OWNER_EMAIL is not set");
    return { ok: false, reason: "error" };
  }

  const auth = getAdminAuth();
  let claims;
  try {
    claims = await auth.verifyIdToken(idToken, true);
  } catch (error) {
    console.error("sign-in: invalid ID token", error);
    return { ok: false, reason: "error" };
  }

  if (!claims.email_verified || !isOwner(claims.email)) {
    console.warn("sign-in denied for a non-owner account");
    return { ok: false, reason: "denied", email: claims.email ?? "" };
  }
  if (Date.now() / 1000 - claims.auth_time > RECENT_SIGN_IN_S) {
    return { ok: false, reason: "error" };
  }

  try {
    const session = await auth.createSessionCookie(idToken, { expiresIn: SESSION_MAX_AGE_MS });
    (await cookies()).set(SESSION_COOKIE, session, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_MS / 1000,
    });
  } catch (error) {
    console.error("sign-in: could not create the session cookie", error);
    return { ok: false, reason: "error" };
  }
  return { ok: true };
}

export async function signOut() {
  const store = await cookies();
  const cookie = store.get(SESSION_COOKIE)?.value;
  store.delete(SESSION_COOKIE);
  if (cookie) {
    // Revoke so a copied cookie stops working too. Best effort.
    try {
      const claims = await getAdminAuth().verifySessionCookie(cookie);
      await getAdminAuth().revokeRefreshTokens(claims.sub);
    } catch {}
  }
  redirect("/login");
}
