import { FieldValue } from "firebase-admin/firestore";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getDb } from "@/lib/firestore";
import type { Agent } from "../auth";
import { requireRun } from "../records";
import { ok, safe, ToolError } from "../tool";
import { millis, redact, siteKey } from "../util";
import { buildPlaybook } from "./sites";

export const RUN_KINDS = ["apply", "search", "sync", "signup"] as const;
export const LOG_LEVELS = ["info", "warn", "block", "error"] as const;
export const RUN_RESULTS = ["ok", "blocked", "error"] as const;

export function registerRunTools(server: McpServer, agent: Agent) {
  const db = getDb();

  server.registerTool(
    "run_start",
    {
      description:
        "First call of every routine (apply, search, sync, signup). Returns run_id; pass it to every write and to run_finish.",
      inputSchema: {
        kind: z.enum(RUN_KINDS),
        site: z.string().optional().describe("Domain or URL of the site, e.g. jobs.ashbyhq.com"),
        job_id: z.string().optional(),
        skill_version: z.string().optional().describe("Version of the skill or prompt driving this run"),
      },
    },
    safe("run_start", async ({ kind, site, job_id, skill_version }) => {
      const ref = await db.collection("runs").add({
        kind,
        site: site ? siteKey(site) : null,
        jobId: job_id ?? null,
        skillVersion: skill_version ?? null,
        agent: agent.name,
        agentId: agent.id,
        startedAt: FieldValue.serverTimestamp(),
        finishedAt: null,
        result: null,
        summary: null,
      });
      return ok({ run_id: ref.id });
    }),
  );

  server.registerTool(
    "run_log",
    {
      description:
        "Log one step of a run. Levels: info (normal step), warn (odd but continued), block (needs Matt), error (stopped). Never include passwords or codes; secret-looking keys in data are redacted.",
      inputSchema: {
        run_id: z.string(),
        level: z.enum(LOG_LEVELS),
        step: z.string().describe("Short step name, e.g. open_form, fill_fields, submit"),
        message: z.string(),
        data: z.record(z.string(), z.unknown()).optional().describe("Fields and values in use"),
        screenshot_url: z.string().url().optional(),
      },
    },
    safe("run_log", async ({ run_id, level, step, message, data, screenshot_url }) => {
      await requireRun(run_id);
      const ref = await db.collection("run_logs").add({
        runId: run_id,
        at: FieldValue.serverTimestamp(),
        level,
        step,
        message,
        data: data ? redact(data) : null,
        screenshotUrl: screenshot_url ?? null,
        agent: agent.name,
      });
      return ok({ log_id: ref.id });
    }),
  );

  server.registerTool(
    "run_finish",
    {
      description:
        "Last call of every run. result: ok (done), blocked (needs Matt; also call blocker_add), error (something broke).",
      inputSchema: {
        run_id: z.string(),
        result: z.enum(RUN_RESULTS),
        summary: z.string().describe("One or two sentences on what happened"),
      },
    },
    safe("run_finish", async ({ run_id, result, summary }) => {
      const snap = await requireRun(run_id);
      if (snap.get("finishedAt")) throw new ToolError(`Run ${run_id} is already finished.`);
      await snap.ref.update({ result, summary, finishedAt: FieldValue.serverTimestamp() });
      return ok({ run_id, result });
    }),
  );

  server.registerTool(
    "run_get",
    {
      description:
        "Debug bundle for a run: the run, its steps in order, the job, and the site playbook in use. Use when Matt pastes a run_id.",
      inputSchema: { run_id: z.string() },
    },
    safe("run_get", async ({ run_id }) => {
      const snap = await requireRun(run_id);
      const run = snap.data()!;

      const logsSnap = await db.collection("run_logs").where("runId", "==", run_id).get();
      const logs = logsSnap.docs
        .sort((a, b) => millis(a.get("at")) - millis(b.get("at")))
        .map((d) => ({ id: d.id, ...d.data() }));

      const jobSnap = run.jobId ? await db.collection("jobs").doc(run.jobId).get() : null;
      const playbook = run.site ? await buildPlaybook(run.site) : null;

      return ok({
        run: { id: snap.id, ...run },
        logs,
        job: jobSnap?.exists ? { id: jobSnap.id, ...jobSnap.data() } : null,
        playbook,
      });
    }),
  );
}
