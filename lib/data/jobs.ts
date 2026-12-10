import "server-only";
import type { DocumentData, DocumentSnapshot } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { requireOwner } from "@/lib/auth/session";
import { isStage, OWNER_ACTOR, type Stage } from "@/lib/domain";
import { getDb } from "@/lib/firestore";
import { siteKey } from "@/lib/mcp/util";
import { fail, iso, ms, str, strList } from "./util";

export type JobSummary = {
  id: string;
  title: string;
  company: string;
  channel: string | null;
  stage: Stage;
  rating: number | null;
  url: string | null;
  site: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  appliedAt: string | null;
};

export type Job = JobSummary & {
  region: string | null;
  salary: string | null;
  weakPoints: string[];
  notes: string | null;
  createdBy: string | null;
  lastRunId: string | null;
};

const SUMMARY_FIELDS = ["title", "company", "channel", "stage", "rating", "url", "createdAt", "updatedAt", "appliedAt"];

function toSummary(id: string, d: DocumentData): JobSummary {
  const url = str(d.url);
  return {
    id,
    title: str(d.title) ?? "—",
    company: str(d.company) ?? "—",
    channel: str(d.channel),
    stage: isStage(d.stage) ? d.stage : "queued",
    rating: typeof d.rating === "number" ? d.rating : null,
    url,
    site: url ? siteKey(url) : null,
    createdAt: iso(d.createdAt),
    updatedAt: iso(d.updatedAt),
    appliedAt: iso(d.appliedAt),
  };
}

function toJob(snap: DocumentSnapshot): Job {
  const d = snap.data() ?? {};
  return {
    ...toSummary(snap.id, d),
    region: str(d.region),
    salary: str(d.salary),
    weakPoints: strList(d.weakPoints),
    notes: str(d.notes),
    createdBy: str(d.createdBy),
    lastRunId: str(d.lastRunId),
  };
}

/** Last activity, for sorting: updated, else created. */
export function jobActivity(job: JobSummary): number {
  return ms(job.updatedAt) || ms(job.createdAt);
}

export async function listJobs(): Promise<JobSummary[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("jobs").select(...SUMMARY_FIELDS).get();
    return snap.docs.map((d) => toSummary(d.id, d.data())).sort((a, b) => jobActivity(b) - jobActivity(a));
  } catch (error) {
    fail("listJobs", error);
  }
}

export async function getJob(id: string): Promise<Job | null> {
  await requireOwner();
  if (!id || id.includes("/")) return null;
  try {
    const snap = await getDb().collection("jobs").doc(id).get();
    return snap.exists ? toJob(snap) : null;
  } catch (error) {
    fail("getJob", error);
  }
}

/** Title and company for a set of job ids (for lists that link to jobs). */
export async function jobNames(ids: (string | null)[]): Promise<Map<string, { title: string; company: string }>> {
  await requireOwner();
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id) && !id!.includes("/")))];
  const out = new Map<string, { title: string; company: string }>();
  if (!unique.length) return out;
  try {
    const db = getDb();
    const snaps = await db.getAll(...unique.map((id) => db.collection("jobs").doc(id)), { fieldMask: ["title", "company"] });
    for (const s of snaps) {
      if (s.exists) out.set(s.id, { title: str(s.get("title")) ?? "—", company: str(s.get("company")) ?? "—" });
    }
    return out;
  } catch (error) {
    fail("jobNames", error);
  }
}

/** Same writes as the MCP tool job_set_stage, recorded as the owner. */
export async function setJobStage(jobId: string, stage: Stage, note: string | null) {
  await requireOwner();
  const db = getDb();
  const ref = db.collection("jobs").doc(jobId);
  const snap = await ref.get();
  if (!snap.exists) return { ok: false as const };

  const from = snap.get("stage") ?? null;
  if (from === stage) return { ok: true as const, changed: false };
  const now = FieldValue.serverTimestamp();
  const update: Record<string, unknown> = { stage, updatedAt: now };
  if (stage === "applied" && !snap.get("appliedAt")) update.appliedAt = now;

  const batch = db.batch();
  batch.update(ref, update);
  batch.set(db.collection("events").doc(), {
    jobId,
    type: stage === "applied" ? "sent" : "stage",
    from,
    to: stage,
    actor: OWNER_ACTOR,
    note,
    runId: null,
    at: now,
  });
  await batch.commit();
  return { ok: true as const, changed: true };
}
