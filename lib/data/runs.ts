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
