import { getDb } from "@/lib/firestore";
import { ToolError } from "./tool";

/** Load a run or fail with a message the agent can act on. */
export async function requireRun(runId: string) {
  const snap = await getDb().collection("runs").doc(runId).get();
  if (!snap.exists) throw new ToolError(`Run ${runId} not found. Call run_start first.`);
  return snap;
}
