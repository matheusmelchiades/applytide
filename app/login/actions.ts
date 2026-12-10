"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminAuth } from "@/lib/firestore";
import { canSignIn } from "@/lib/auth/allowlist";
import { isUid } from "@/lib/data/db";
import { touchUser } from "@/lib/data/users";
import { SESSION_COOKIE, SESSION_MAX_AGE_MS } from "@/lib/auth/session";

export type SignInResult = { ok: true; welcome: boolean } | { ok: false; reason: "denied"; email: string } | { ok: false; reason: "error" };

/** Max age of the Google sign-in that may become a session cookie. */
const RECENT_SIGN_IN_S = 5 * 60;

/**
 * Exchange a fresh Firebase ID token for an httpOnly session cookie.
 * Any Google account with a verified email may sign in (and gets its own
 * workspace), unless ALLOWED_EMAILS is set and doesn't list it: then "denied"
 * and nothing is set. The first sign-in creates users/{uid}.
 */
export async function signIn(idToken: string): Promise<SignInResult> {
  if (typeof idToken !== "string" || idToken.length > 8192) return { ok: false, reason: "error" };

  const auth = getAdminAuth();
  let claims;
  try {
    claims = await auth.verifyIdToken(idToken, true);
  } catch (error) {
    console.error("sign-in: invalid ID token", error);
    return { ok: false, reason: "error" };
  }

  if (!canSignIn(claims) || !isUid(claims.uid)) {
    console.warn("sign-in denied: unverified email or not on ALLOWED_EMAILS");
    return { ok: false, reason: "denied", email: claims.email ?? "" };
  }
  if (Date.now() / 1000 - claims.auth_time > RECENT_SIGN_IN_S) {
    return { ok: false, reason: "error" };
  }

  let created = false;
  try {
    ({ created } = await touchUser(claims.uid, claims.email!, typeof claims.name === "string" ? claims.name.slice(0, 200) : null));
  } catch (error) {
    console.error("sign-in: could not record the user", error);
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
  return { ok: true, welcome: created };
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
