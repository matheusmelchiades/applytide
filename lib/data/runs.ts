import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { requireOwner } from "@/lib/auth/session";
import { getDb } from "@/lib/firestore";
import { fail, iso, ms, str } from "./util";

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
export async function runsNeedingLook(limit = 6): Promise<RunSummary[]> {
  await requireOwner();
  try {
    const runs = getDb().collection("runs");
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

export async function jobRuns(jobId: string): Promise<RunSummary[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("runs").where("jobId", "==", jobId).get();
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

export async function listRuns(): Promise<RunSummary[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("runs").orderBy("startedAt", "desc").limit(RUNS_CAP).get();
    return snap.docs.map((d) => toRun(d.id, d.data()));
  } catch (error) {
    fail("listRuns", error);
  }
}

export async function getRun(id: string): Promise<RunSummary | null> {
  await requireOwner();
  if (!id || id.includes("/")) return null;
  try {
    const snap = await getDb().collection("runs").doc(id).get();
    return snap.exists ? toRun(snap.id, snap.data()!) : null;
  } catch (error) {
    fail("getRun", error);
  }
}

/** A run's steps in order. Data was redacted by run_log before it was stored. */
export async function runLogs(runId: string): Promise<RunLog[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("run_logs").where("runId", "==", runId).get();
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
