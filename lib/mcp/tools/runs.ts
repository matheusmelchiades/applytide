import "server-only";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getProfileRaw, profileGaps } from "@/lib/data/profile";
import { jobExists } from "@/lib/data/jobs";
import { finishRun, logRun, runBundle, startRun } from "@/lib/data/runs";
import { LOG_LEVELS, RUN_KINDS, RUN_RESULTS } from "@/lib/domain";
import type { Agent } from "../auth";
import { ok, requireWrite, safe, ToolError } from "../tool";

export function registerRunTools(server: McpServer, agent: Agent) {
  const { uid } = agent;

  server.registerTool(
    "run_start",
    {
      description:
        "First call of every routine (apply, hunt, search, sync, signup). hunt = find new jobs and queue them. Returns run_id; pass it to every write and to run_finish. For apply and hunt it may also return warnings: what the profile is missing. Act on them before opening any form.",
      inputSchema: {
        kind: z.enum(RUN_KINDS),
        site: z.string().max(500).optional().describe("Domain or URL of the site, e.g. jobs.ashbyhq.com"),
        job_id: z.string().optional(),
        skill_version: z.string().max(100).optional().describe("Version of the skill or prompt driving this run"),
      },
    },
    safe("run_start", async ({ kind, site, job_id, skill_version }) => {
      requireWrite(agent);
      if ((kind === "apply" || kind === "search" || kind === "hunt") && !(await getProfileRaw(uid))) {
        throw new ToolError("Profile is empty. Ask the user to fill it in before applying or searching for jobs; do not guess.");
      }
      if (job_id && !(await jobExists(uid, job_id))) throw new ToolError(`Job ${job_id} not found.`);
      const runId = await startRun(uid, { kind, site, jobId: job_id, skillVersion: skill_version }, agent);
      const warnings = kind === "apply" || kind === "hunt" ? await profileGaps(uid) : [];
      return ok(warnings.length ? { run_id: runId, warnings } : { run_id: runId });
    }),
  );

  server.registerTool(
    "run_log",
    {
      description:
        "Log one step of a run. Levels: info (normal step), warn (odd but continued), block (needs the user), error (stopped). Never include passwords or codes; secret-looking keys in data are redacted.",
      inputSchema: {
        run_id: z.string(),
        level: z.enum(LOG_LEVELS),
        step: z.string().max(200).describe("Short step name, e.g. open_form, fill_fields, submit"),
        message: z.string().max(5000),
        data: z.record(z.string(), z.unknown()).optional().describe("Fields and values in use"),
        screenshot_url: z.string().url().max(2000).optional(),
      },
    },
    safe("run_log", async ({ run_id, level, step, message, data, screenshot_url }) => {
      requireWrite(agent);
      const id = await logRun(uid, { runId: run_id, level, step, message, data, screenshotUrl: screenshot_url }, agent.name);
      return ok({ log_id: id });
    }),
  );

  server.registerTool(
    "run_finish",
    {
      description:
        "Last call of every run. result: ok (done), blocked (needs the user; also call blocker_add), error (something broke).",
      inputSchema: {
        run_id: z.string(),
        result: z.enum(RUN_RESULTS),
        summary: z.string().max(2000).describe("One or two sentences on what happened"),
      },
    },
    safe("run_finish", async ({ run_id, result, summary }) => {
      requireWrite(agent);
      await finishRun(uid, run_id, result, summary);
      return ok({ run_id, result });
    }),
  );

  server.registerTool(
    "run_get",
    {
      description:
        "Debug bundle for a run: the run, its steps in order, the job, and the site playbook in use. Use when the user pastes a run_id.",
      inputSchema: { run_id: z.string() },
    },
    safe("run_get", async ({ run_id }) => ok(await runBundle(uid, run_id))),
  );
}
