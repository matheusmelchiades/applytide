import "server-only";
import type { DocumentData, DocumentSnapshot } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { millis, redact, siteKey } from "@/lib/mcp/util";
import { isDocId, userCol } from "./db";
import { getJobRaw } from "./jobs";
import { buildPlaybook } from "./sites";
import { DataError, fail, iso, ms, str } from "./util";

export type RunResult = "ok" | "blocked" | "error";

export type RunSummary = {
  id: string;
  kind: string;
  site: string | null;
  jobId: string | null;
  agent: string | null;
  agentId: string | null;
  skillVersion: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  result: RunResult | null;
  summary: string | null;
};

export function toRun(id: string, d: DocumentData): RunSummary {
  const result = d.result === "ok" || d.result === "blocked" || d.result === "error" ? d.result : null;
  return {
    id,
    kind: str(d.kind) ?? "—",
    site: str(d.site),
    jobId: str(d.jobId),
    agent: str(d.agent),
    agentId: str(d.agentId),
    skillVersion: str(d.skillVersion),
    startedAt: iso(d.startedAt),
    finishedAt: iso(d.finishedAt),
    result,
    summary: str(d.summary),
  };
}

export const byStartDesc = (a: RunSummary, b: RunSummary) => ms(b.startedAt) - ms(a.startedAt);

/** Runs that ended blocked or with an error, newest first. */
export async function runsNeedingLook(uid: string, limit = 6): Promise<RunSummary[]> {
  try {
    const runs = userCol(uid, "runs");
    const [blocked, errored] = await Promise.all([
      runs.where("result", "==", "blocked").get(),
      runs.where("result", "==", "error").get(),
    ]);
    return [...blocked.docs, ...errored.docs]
      .map((d) => toRun(d.id, d.data()))
      .sort((a, b) => ms(b.finishedAt) - ms(a.finishedAt))
      .slice(0, limit);
  } catch (error) {
    fail("runsNeedingLook", error);
  }
}

export async function jobRuns(uid: string, jobId: string): Promise<RunSummary[]> {
  try {
    const snap = await userCol(uid, "runs").where("jobId", "==", jobId).get();
    return snap.docs.map((d) => toRun(d.id, d.data())).sort(byStartDesc);
  } catch (error) {
    fail("jobRuns", error);
  }
}

export type RunLog = {
  id: string;
  at: string | null;
  level: "info" | "warn" | "block" | "error";
  step: string;
  message: string;
  data: string | null;
  screenshotUrl: string | null;
  agent: string | null;
};

/** Newest runs (single-field order, no index needed). Filtering happens in memory. */
export const RUNS_CAP = 500;

export async function listRuns(uid: string): Promise<RunSummary[]> {
  try {
    const snap = await userCol(uid, "runs").orderBy("startedAt", "desc").limit(RUNS_CAP).get();
    return snap.docs.map((d) => toRun(d.id, d.data()));
  } catch (error) {
    fail("listRuns", error);
  }
}

export async function getRun(uid: string, id: string): Promise<RunSummary | null> {
  if (!isDocId(id)) return null;
  try {
    const snap = await userCol(uid, "runs").doc(id).get();
    return snap.exists ? toRun(snap.id, snap.data()!) : null;
  } catch (error) {
    fail("getRun", error);
  }
}

/** A run's steps in order. Data was redacted by run_log before it was stored. */
export async function runLogs(uid: string, runId: string): Promise<RunLog[]> {
  try {
    const snap = await userCol(uid, "run_logs").where("runId", "==", runId).get();
    return snap.docs
      .map((d) => {
        const l = d.data();
        const level = ["info", "warn", "block", "error"].includes(l.level) ? l.level : "info";
        return {
          id: d.id,
          at: iso(l.at),
          level,
          step: str(l.step) ?? "—",
          message: typeof l.message === "string" ? l.message : "",
          data: l.data && typeof l.data === "object" ? JSON.stringify(plainJson(l.data), null, 2) : null,
          screenshotUrl: str(l.screenshotUrl),
          agent: str(l.agent),
        } satisfies RunLog;
      })
      .sort((a, b) => ms(a.at) - ms(b.at));
  } catch (error) {
    fail("runLogs", error);
  }
}

function plainJson(value: unknown): unknown {
  const asIso = iso(value);
  if (asIso && typeof value !== "string") return asIso;
  if (Array.isArray(value)) return value.map(plainJson);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plainJson(v)]));
  return value;
}

// --- Used by the MCP tools ---------------------------------------------------

/** Load one of this user's runs or fail with a message the agent can act on. */
export async function requireRun(uid: string, runId: string): Promise<DocumentSnapshot> {
  const snap = isDocId(runId) ? await userCol(uid, "runs").doc(runId).get() : null;
  if (!snap?.exists) throw new DataError(`Run ${runId} not found. Call run_start first.`);
  return snap;
}

export async function startRun(
  uid: string,
  input: { kind: string; site?: string; jobId?: string; skillVersion?: string },
  agent: { id: string; name: string },
): Promise<string> {
  const ref = await userCol(uid, "runs").add({
    kind: input.kind,
    site: input.site ? siteKey(input.site) : null,
    jobId: input.jobId ?? null,
    skillVersion: input.skillVersion ?? null,
    agent: agent.name,
    agentId: agent.id,
    startedAt: FieldValue.serverTimestamp(),
    finishedAt: null,
    result: null,
    summary: null,
  });
  return ref.id;
}

export async function logRun(
  uid: string,
  input: { runId: string; level: string; step: string; message: string; data?: Record<string, unknown>; screenshotUrl?: string },
  actor: string,
): Promise<string> {
  await requireRun(uid, input.runId);
  const ref = await userCol(uid, "run_logs").add({
    runId: input.runId,
    at: FieldValue.serverTimestamp(),
    level: input.level,
    step: input.step,
    message: input.message,
    data: input.data ? redact(input.data) : null,
    screenshotUrl: input.screenshotUrl ?? null,
    agent: actor,
  });
  return ref.id;
}

export async function finishRun(uid: string, runId: string, result: string, summary: string) {
  const snap = await requireRun(uid, runId);
  if (snap.get("finishedAt")) throw new DataError(`Run ${runId} is already finished.`);
  const kind = snap.get("kind");
  if (result === "ok" && (kind === "apply" || kind === "search" || kind === "hunt")) {
    const logged = await userCol(uid, "run_logs").where("runId", "==", runId).limit(1).get();
    if (logged.empty) {
      throw new DataError(
        "This run has no steps. Call run_log for what you did (or why you couldn't) before run_finish ok; if nothing could be done, finish as blocked or error.",
      );
    }
  }
  await snap.ref.update({ result, summary, finishedAt: FieldValue.serverTimestamp() });
}

/** Debug bundle: the run, its steps in order, the job and the site playbook. */
export async function runBundle(uid: string, runId: string) {
  const snap = await requireRun(uid, runId);
  const run = snap.data()!;
  const logsSnap = await userCol(uid, "run_logs").where("runId", "==", runId).get();
  const logs = logsSnap.docs
    .sort((a, b) => millis(a.get("at")) - millis(b.get("at")))
    .map((d) => ({ id: d.id, ...d.data() }));
  const job = typeof run.jobId === "string" ? await getJobRaw(uid, run.jobId) : null;
  const playbook = typeof run.site === "string" ? await buildPlaybook(uid, run.site) : null;
  return { run: { id: snap.id, ...run }, logs, job, playbook };
}
