import "server-only";
import type { CollectionReference, DocumentReference } from "firebase-admin/firestore";
import { getDb } from "@/lib/firestore";

/**
 * The only place Firestore paths are built. Every user's data lives under
 * users/{uid}; agent tokens stay top-level at agents/{hash}.
 */
export const USER_COLLECTIONS = [
  "profile",
  "answers",
  "sites",
  "site_learnings",
  "jobs",
  "events",
  "blockers",
  "runs",
  "run_logs",
] as const;
export type UserCollection = (typeof USER_COLLECTIONS)[number];

export const USERS = "users";
export const AGENTS = "agents";

const UID = /^[A-Za-z0-9_-]{1,128}$/;
const DOC_ID = /^[A-Za-z0-9_.@:-]{1,256}$/;

export function isUid(value: unknown): value is string {
  return typeof value === "string" && UID.test(value);
}

/** Doc ids from tool inputs or URLs: no slashes, no "." or "..". */
export function isDocId(value: unknown): value is string {
  return typeof value === "string" && DOC_ID.test(value) && value !== "." && value !== "..";
}

function checkUid(uid: string): string {
  // A uid that could escape users/{uid} is a bug upstream, never data.
  if (!isUid(uid)) throw new Error("Invalid uid");
  return uid;
}

export function userRef(uid: string): DocumentReference {
  return getDb().collection(USERS).doc(checkUid(uid));
}

export function userCol(uid: string, name: UserCollection): CollectionReference {
  return userRef(uid).collection(name);
}

export function agentsCol(): CollectionReference {
  return getDb().collection(AGENTS);
}

/** Scratch collection for POST /api/smoke; holds no user data. */
export function smokeCol(): CollectionReference {
  return getDb().collection("_smoke");
}

/** Top-level collections from the single-user version, read only by the migration. */
export function legacyCol(name: UserCollection): CollectionReference {
  return getDb().collection(name);
}

export function batch() {
  return getDb().batch();
}
