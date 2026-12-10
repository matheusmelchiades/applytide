import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { isDocId, userCol } from "./db";
import { jobExists } from "./jobs";
import { DataError, fail, iso, ms, str } from "./util";

export type Blocker = {
  id: string;
  what: string;
  jobId: string | null;
  link: string | null;
  dueDate: string | null;
  status: "open" | "done";
  runId: string | null;
  createdBy: string | null;
  createdAt: string | null;
  doneAt: string | null;
  doneBy: string | null;
};

function toBlocker(id: string, d: DocumentData): Blocker {
  const due = str(d.dueDate);
  return {
    id,
    what: str(d.what) ?? "—",
    jobId: str(d.jobId),
    link: str(d.link),
    dueDate: due && /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null,
    status: d.status === "done" ? "done" : "open",
    runId: str(d.runId),
    createdBy: str(d.createdBy),
    createdAt: iso(d.createdAt),
    doneAt: iso(d.doneAt),
    doneBy: str(d.doneBy),
  };
}

/** Deadline first (soonest on top), then the rest, newest first. */
export function sortBlockers(list: Blocker[]): Blocker[] {
  return [...list].sort((a, b) => {
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return ms(b.createdAt) - ms(a.createdAt);
  });
}

export async function openBlockers(uid: string): Promise<Blocker[]> {
  try {
    const snap = await userCol(uid, "blockers").where("status", "==", "open").get();
    return sortBlockers(snap.docs.map((d) => toBlocker(d.id, d.data())));
  } catch (error) {
    fail("openBlockers", error);
  }
}

export async function jobBlockers(uid: string, jobId: string): Promise<Blocker[]> {
  try {
    const snap = await userCol(uid, "blockers").where("jobId", "==", jobId).get();
    const all = snap.docs.map((d) => toBlocker(d.id, d.data()));
    return [...sortBlockers(all.filter((b) => b.status === "open")), ...all.filter((b) => b.status === "done").sort((a, b) => ms(b.doneAt) - ms(a.doneAt))];
  } catch (error) {
    fail("jobBlockers", error);
  }
}

export async function runBlockers(uid: string, runId: string): Promise<Blocker[]> {
  try {
    const snap = await userCol(uid, "blockers").where("runId", "==", runId).get();
    return sortBlockers(snap.docs.map((d) => toBlocker(d.id, d.data())));
  } catch (error) {
    fail("runBlockers", error);
  }
}

/** Close a blocker. Shared by the control app (actor USER_ACTOR) and the MCP tool blocker_done. */
export async function markBlockerDone(uid: string, id: string, actor: string, note: string | null = null) {
  if (!isDocId(id)) return { ok: false as const };
  const ref = userCol(uid, "blockers").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { ok: false as const };
  if (snap.get("status") === "done") return { ok: true as const, changed: false };
  await ref.update({ status: "done", doneAt: FieldValue.serverTimestamp(), doneBy: actor, doneNote: note });
  return { ok: true as const, changed: true };
}

/** Add an item to the user's "Needs you" list. The run is checked by the caller. */
export async function addBlocker(
  uid: string,
  input: { runId: string; what: string; jobId?: string; link?: string; dueDate?: string },
  actor: string,
): Promise<string> {
  if (input.jobId && !(await jobExists(uid, input.jobId))) throw new DataError(`Job ${input.jobId} not found.`);
  const ref = await userCol(uid, "blockers").add({
    what: input.what,
    jobId: input.jobId ?? null,
    link: input.link ?? null,
    dueDate: input.dueDate ?? null,
    status: "open",
    runId: input.runId,
    createdBy: actor,
    createdAt: FieldValue.serverTimestamp(),
    doneAt: null,
  });
  return ref.id;
}
