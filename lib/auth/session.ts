import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isUid } from "@/lib/data/db";
import { getAdminAuth } from "@/lib/firestore";
import { canSignIn } from "./allowlist";

export const SESSION_COOKIE = "__session";
/** Firebase allows 5 minutes to 14 days. */
export const SESSION_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000;

/** The signed-in user. `uid` is the only key to their data, and it comes only from here. */
/** `picture` is the Google profile photo URL from the ID token, when there is one. */
export type SessionUser = { uid: string; email: string; name: string | null; picture: string | null };

/**
 * The signed-in user, or null. Verifies the Firebase session cookie with
 * firebase-admin (including revocation), a verified email and the optional
 * allowlist. Cached per request, so pages, layouts and actions can all call it.
 */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!cookie) return null;
  // Verifying reads the clock; keep it out of any prerender.
  await io();
  try {
    const claims = await getAdminAuth().verifySessionCookie(cookie, true);
    // Removing someone from ALLOWED_EMAILS ends their sessions too.
    if (!canSignIn(claims) || !isUid(claims.uid)) return null;
    return {
      uid: claims.uid,
      email: claims.email!,
      name: typeof claims.name === "string" ? claims.name : null,
      picture: typeof claims.picture === "string" && claims.picture.startsWith("https://") ? claims.picture : null,
    };
  } catch {
    // Expired, revoked or forged cookies all mean "not signed in".
    return null;
  }
});

/** Use at the top of every protected page component and server action. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}
