import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { userCol } from "./db";

/** The raw profile document (profile/main), or null when the user hasn't filled it yet. */
export async function getProfileRaw(uid: string): Promise<Record<string, unknown> | null> {
  const snap = await userCol(uid, "profile").doc("main").get();
  return snap.exists ? (snap.data() ?? {}) : null;
}

export type ProfileBasics = { name: string; headline: string; location: string; email: string; neverClaim: string[] };

/** The first fields of a profile, from /welcome. Merges, so it never drops what's already there. */
export async function saveProfileBasics(uid: string, basics: ProfileBasics, actor: string) {
  await userCol(uid, "profile").doc("main").set(
    { ...basics, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor },
    { merge: true },
  );
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** The fields /welcome edits, with empty strings for missing ones. */
export async function getProfileBasics(uid: string): Promise<ProfileBasics> {
  const p = (await getProfileRaw(uid)) ?? {};
  return {
    name: text(p.name),
    headline: text(p.headline),
    location: text(p.location),
    email: text(p.email),
    neverClaim: Array.isArray(p.neverClaim) ? p.neverClaim.filter((x): x is string => typeof x === "string") : [],
  };
}
