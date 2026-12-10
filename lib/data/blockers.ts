import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { requireOwner } from "@/lib/auth/session";
import { OWNER_ACTOR } from "@/lib/domain";
import { getDb } from "@/lib/firestore";
import { fail, iso, ms, str } from "./util";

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

export async function openBlockers(): Promise<Blocker[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("blockers").where("status", "==", "open").get();
    return sortBlockers(snap.docs.map((d) => toBlocker(d.id, d.data())));
  } catch (error) {
    fail("openBlockers", error);
  }
}

export async function jobBlockers(jobId: string): Promise<Blocker[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("blockers").where("jobId", "==", jobId).get();
    const all = snap.docs.map((d) => toBlocker(d.id, d.data()));
    return [...sortBlockers(all.filter((b) => b.status === "open")), ...all.filter((b) => b.status === "done").sort((a, b) => ms(b.doneAt) - ms(a.doneAt))];
  } catch (error) {
    fail("jobBlockers", error);
  }
}

export async function runBlockers(runId: string): Promise<Blocker[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("blockers").where("runId", "==", runId).get();
    return sortBlockers(snap.docs.map((d) => toBlocker(d.id, d.data())));
  } catch (error) {
    fail("runBlockers", error);
  }
}

/** Same as the MCP tool blocker_done, recorded as the owner. */
export async function markBlockerDone(id: string) {
  await requireOwner();
  const ref = getDb().collection("blockers").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { ok: false as const };
  if (snap.get("status") === "done") return { ok: true as const, changed: false };
  await ref.update({ status: "done", doneAt: FieldValue.serverTimestamp(), doneBy: OWNER_ACTOR, doneNote: null });
  return { ok: true as const, changed: true };
}
