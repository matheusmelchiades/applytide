import "server-only";
import type { DocumentData, DocumentReference, DocumentSnapshot, QueryDocumentSnapshot } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { isStage, type Stage } from "@/lib/domain";
import { millis, normalizeText, siteKey, urlKey } from "@/lib/mcp/util";
import { batch, isDocId, userCol } from "./db";
import { DataError, fail, iso, ms, str, strList } from "./util";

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

export async function listJobs(uid: string): Promise<JobSummary[]> {
  try {
    const snap = await userCol(uid, "jobs").select(...SUMMARY_FIELDS).get();
    return snap.docs.map((d) => toSummary(d.id, d.data())).sort((a, b) => jobActivity(b) - jobActivity(a));
  } catch (error) {
    fail("listJobs", error);
  }
}

export async function getJob(uid: string, id: string): Promise<Job | null> {
  if (!isDocId(id)) return null;
  try {
    const snap = await userCol(uid, "jobs").doc(id).get();
    return snap.exists ? toJob(snap) : null;
  } catch (error) {
    fail("getJob", error);
  }
}

/** The raw job document, for the MCP debug bundle. */
export async function getJobRaw(uid: string, id: string): Promise<Record<string, unknown> | null> {
  if (!isDocId(id)) return null;
  const snap = await userCol(uid, "jobs").doc(id).get();
  return snap.exists ? { id: snap.id, ...snap.data() } : null;
}

export async function jobExists(uid: string, id: string): Promise<boolean> {
  return isDocId(id) && (await userCol(uid, "jobs").doc(id).get()).exists;
}

/** Title and company for a set of job ids (for lists that link to jobs). */
export async function jobNames(uid: string, ids: (string | null)[]): Promise<Map<string, { title: string; company: string }>> {
  const unique = [...new Set(ids.filter(isDocId))];
  const out = new Map<string, { title: string; company: string }>();
  if (!unique.length) return out;
  try {
    const jobs = userCol(uid, "jobs");
    const snaps = await jobs.firestore.getAll(...unique.map((id) => jobs.doc(id)), { fieldMask: ["title", "company"] });
    for (const s of snaps) {
      if (s.exists) out.set(s.id, { title: str(s.get("title")) ?? "—", company: str(s.get("company")) ?? "—" });
    }
    return out;
  } catch (error) {
    fail("jobNames", error);
  }
}

/**
 * Move a job to a stage and log it in the timeline. Shared by the control
 * app (actor USER_ACTOR) and the MCP tool job_set_stage (actor = agent name).
 */
export async function setJobStage(
  uid: string,
  jobId: string,
  stage: Stage,
  opts: { note: string | null; actor: string; runId?: string | null; skipIfSame?: boolean },
): Promise<{ found: false } | { found: true; changed: boolean; from: string | null; eventId: string | null }> {
  if (!isDocId(jobId)) return { found: false };
  const jobs = userCol(uid, "jobs");
  const ref = jobs.doc(jobId);
  const snap = await ref.get();
  if (!snap.exists) return { found: false };

  const from: string | null = snap.get("stage") ?? null;
  if (opts.skipIfSame && from === stage) return { found: true, changed: false, from, eventId: null };
  const now = FieldValue.serverTimestamp();
  const update: Record<string, unknown> = { stage, updatedAt: now };
  if (stage === "applied" && !snap.get("appliedAt")) update.appliedAt = now;

  const b = batch();
  b.update(ref, update);
  const eventRef = userCol(uid, "events").doc();
  b.set(eventRef, {
    jobId,
    type: stage === "applied" ? "sent" : "stage",
    from,
    to: stage,
    actor: opts.actor,
    note: opts.note,
    runId: opts.runId ?? null,
    at: now,
  });
  await b.commit();
  return { found: true, changed: true, from, eventId: eventRef.id };
}

// --- Used by the MCP tools ---------------------------------------------------

export function jobFindSummary(id: string, d: DocumentData) {
  return {
    job_id: id,
    title: d.title,
    company: d.company,
    url: d.url ?? null,
    channel: d.channel ?? null,
    stage: d.stage,
    updated_at: d.updatedAt ?? null,
  };
}

async function findExisting(uid: string, url?: string, company?: string, title?: string): Promise<QueryDocumentSnapshot[]> {
  const jobs = userCol(uid, "jobs");
  if (url) {
    const byUrl = await jobs.where("urlKey", "==", urlKey(url)).limit(5).get();
    if (!byUrl.empty) return byUrl.docs;
  }
  if (company && title) {
    const byName = await jobs
      .where("companyKey", "==", normalizeText(company))
      .where("titleKey", "==", normalizeText(title))
      .limit(5)
      .get();
    if (!byName.empty) return byName.docs;
  }
  return [];
}

/** By link, by company + title, or (company alone) that company's jobs. */
export async function findJobs(uid: string, q: { url?: string; company?: string; title?: string }) {
  let docs = await findExisting(uid, q.url, q.company, q.title);
  if (!docs.length && q.company && !q.title) {
    docs = (await userCol(uid, "jobs").where("companyKey", "==", normalizeText(q.company)).limit(20).get()).docs;
  }
  return docs.map((d) => jobFindSummary(d.id, d.data()));
}

/** Jobs in one stage, oldest first (single-field query, sorted in memory). */
export async function jobsInStage(uid: string, stage: Stage, limit: number) {
  try {
    const snap = await userCol(uid, "jobs").where("stage", "==", stage).limit(500).get();
    return snap.docs
      .sort((a, b) => millis(a.get("createdAt")) - millis(b.get("createdAt")))
      .slice(0, limit)
      .map((d) => ({ ...jobFindSummary(d.id, d.data()), created_at: d.get("createdAt") ?? null }));
  } catch (error) {
    fail("jobsInStage", error);
  }
}

export type JobInput = {
  job_id?: string;
  title: string;
  company: string;
  url?: string;
  channel?: string;
  region?: string;
  salary?: string;
  rating?: number;
  weak_points?: string[];
  notes?: string;
};

/** Create or update a job without duplicating it. The run must already be checked by the caller. */
export async function upsertJob(
  uid: string,
  input: JobInput,
  ctx: { actor: string; runId: string; runRef: DocumentReference; runJobId: string | null },
): Promise<{ jobId: string; created: boolean }> {
  const jobs = userCol(uid, "jobs");
  // A run started before the job existed gets linked to it, so run_get can show the job.
  const linkRun = async (jobId: string) => {
    if (!ctx.runJobId) await ctx.runRef.update({ jobId });
  };

  const fields: Record<string, unknown> = {
    title: input.title,
    company: input.company,
    titleKey: normalizeText(input.title),
    companyKey: normalizeText(input.company),
    updatedAt: FieldValue.serverTimestamp(),
    lastRunId: ctx.runId,
  };
  if (input.url) {
    fields.url = input.url;
    fields.urlKey = urlKey(input.url);
  }
  for (const key of ["channel", "region", "salary", "rating", "notes"] as const) {
    if (input[key] !== undefined) fields[key] = input[key];
  }
  if (input.weak_points) fields.weakPoints = input.weak_points;

  let ref: DocumentReference | undefined;
  if (input.job_id) {
    if (!(await jobExists(uid, input.job_id))) throw new DataError(`Job ${input.job_id} not found.`);
    ref = jobs.doc(input.job_id);
  } else {
    ref = (await findExisting(uid, input.url, input.company, input.title))[0]?.ref;
  }

  if (ref) {
    await ref.update(fields);
    await linkRun(ref.id);
    return { jobId: ref.id, created: false };
  }

  const created = jobs.doc();
  const b = batch();
  b.set(created, { ...fields, stage: "queued", createdAt: FieldValue.serverTimestamp(), createdBy: ctx.actor });
  b.set(userCol(uid, "events").doc(), {
    jobId: created.id,
    type: "created",
    actor: ctx.actor,
    note: null,
    runId: ctx.runId,
    at: FieldValue.serverTimestamp(),
  });
  await b.commit();
  await linkRun(created.id);
  return { jobId: created.id, created: true };
}
