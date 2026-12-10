import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { requireOwner } from "@/lib/auth/session";
import { getDb } from "@/lib/firestore";
import { fail, iso, ms, str } from "./util";

export type JobEvent = {
  id: string;
  jobId: string | null;
  type: string;
  from: string | null;
  to: string | null;
  actor: string | null;
  note: string | null;
  runId: string | null;
  at: string | null;
};

function toEvent(id: string, d: DocumentData): JobEvent {
  return {
    id,
    jobId: str(d.jobId),
    type: str(d.type) ?? "note",
    from: str(d.from),
    to: str(d.to),
    actor: str(d.actor),
    note: str(d.note),
    runId: str(d.runId),
    at: iso(d.at),
  };
}

/** A job's timeline, oldest first. */
export async function jobEvents(jobId: string): Promise<JobEvent[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("events").where("jobId", "==", jobId).get();
    return snap.docs.map((d) => toEvent(d.id, d.data())).sort((a, b) => ms(a.at) - ms(b.at));
  } catch (error) {
    fail("jobEvents", error);
  }
}

/** Latest events across all jobs (single-field order, no composite index). */
export async function recentEvents(limit = 8): Promise<JobEvent[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("events").orderBy("at", "desc").limit(limit).get();
    return snap.docs.map((d) => toEvent(d.id, d.data()));
  } catch (error) {
    fail("recentEvents", error);
  }
}
