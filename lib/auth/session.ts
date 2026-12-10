import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getAdminAuth } from "@/lib/firestore";
import { isOwner } from "./owner";

export const SESSION_COOKIE = "__session";
/** Firebase allows 5 minutes to 14 days. */
export const SESSION_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000;

export type Owner = { email: string; name: string | null };

/**
 * The signed-in owner, or null. Verifies the Firebase session cookie with
 * firebase-admin (including revocation) and checks it belongs to OWNER_EMAIL.
 * Cached per request, so pages, layouts and actions can all call it.
 */
export const getOwner = cache(async (): Promise<Owner | null> => {
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!cookie) return null;
  // Verifying reads the clock; keep it out of any prerender.
  await io();
  try {
    const claims = await getAdminAuth().verifySessionCookie(cookie, true);
    if (!claims.email_verified || !isOwner(claims.email)) return null;
    return { email: claims.email!, name: typeof claims.name === "string" ? claims.name : null };
  } catch {
    // Expired, revoked or forged cookies all mean "not signed in".
    return null;
  }
});

/** Use at the top of every protected page component and server action. */
export async function requireOwner(): Promise<Owner> {
  const owner = await getOwner();
  if (!owner) redirect("/login");
  return owner;
}
