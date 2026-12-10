import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { agentsCol, userCol, userRef } from "./db";
import { fail } from "./util";

/**
 * Called on every sign-in: the first one creates users/{uid}, later ones
 * refresh email, name and lastSeenAt.
 */
export async function touchUser(uid: string, email: string, name: string | null): Promise<{ created: boolean }> {
  const ref = userRef(uid);
  return ref.firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = FieldValue.serverTimestamp();
    if (!snap.exists) {
      tx.set(ref, { email, name, createdAt: now, lastSeenAt: now });
      return { created: true };
    }
    tx.update(ref, { email, name, lastSeenAt: now });
    return { created: false };
  });
}

export type Workspace = { hasProfile: boolean; agents: number; hasJobs: boolean };

/** What an empty workspace is missing, for /welcome. */
export async function getWorkspace(uid: string): Promise<Workspace> {
  try {
    const [profile, agents, jobs] = await Promise.all([
      userCol(uid, "profile").doc("main").get(),
      agentsCol().where("uid", "==", uid).select("disabled").get(),
      userCol(uid, "jobs").select().limit(1).get(),
    ]);
    return {
      hasProfile: profile.exists,
      agents: agents.docs.filter((d) => d.get("disabled") !== true).length,
      hasJobs: !jobs.empty,
    };
  } catch (error) {
    fail("getWorkspace", error);
  }
}

/** A brand-new workspace: no profile, no agent and no jobs yet. */
export function isEmptyWorkspace(w: Workspace): boolean {
  return !w.hasProfile && w.agents === 0 && !w.hasJobs;
}
