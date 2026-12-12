import "server-only";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { findJobs, jobsInStage, setJobStage, upsertJob } from "@/lib/data/jobs";
import { requireRun } from "@/lib/data/runs";
import { STAGES } from "@/lib/domain";
import type { Agent } from "../auth";
import { ok, requireWrite, safe, ToolError } from "../tool";

export function registerJobTools(server: McpServer, agent: Agent) {
  const { uid } = agent;

  server.registerTool(
    "job_find",
    {
      description:
        "Check whether a job is already tracked, by link or by company + title. Call before applying to avoid duplicates. With only company, lists that company's jobs.",
      inputSchema: {
        url: z.string().max(2000).optional(),
        company: z.string().max(500).optional(),
        title: z.string().max(500).optional(),
      },
    },
    safe("job_find", async ({ url, company, title }) => {
      if (!url && !company) throw new ToolError("Pass url, or company (optionally with title).");
      const jobs = await findJobs(uid, { url, company, title });
      return ok({ found: jobs.length > 0, jobs });
    }),
  );

  server.registerTool(
    "job_list",
    {
      description:
        "List jobs in one stage, oldest first. Use stage queued to get the jobs waiting to be applied to.",
      inputSchema: {
        stage: z.enum(STAGES),
        limit: z.number().int().min(1).max(100).optional().describe("Default 20"),
      },
    },
    safe("job_list", async ({ stage, limit }) => {
      const jobs = await jobsInStage(uid, stage, limit ?? 20);
      return ok({ stage, count: jobs.length, jobs });
    }),
  );

  server.registerTool(
    "job_upsert",
    {
      description:
        "Create or update a job. Matches an existing job by job_id, then link, then company + title. New jobs start in stage queued.",
      inputSchema: {
        run_id: z.string(),
        job_id: z.string().optional(),
        title: z.string().max(500),
        company: z.string().max(500),
        url: z.string().url().max(2000).optional(),
        channel: z.string().max(200).optional().describe("Where it came from, e.g. LinkedIn, Get on Board, Ashby"),
        region: z.string().max(200).optional().describe("e.g. LATAM, Europe, US, Worldwide"),
        salary: z.string().max(500).optional().describe("As written in the posting; never invent"),
        rating: z.number().int().min(1).max(5).optional().describe("Fit, 1 to 5 stars"),
        weak_points: z.array(z.string().max(500)).max(50).optional().describe("Requirements the user does not meet"),
        notes: z.string().max(5000).optional(),
      },
    },
    safe("job_upsert", async ({ run_id, ...input }) => {
      requireWrite(agent);
      const run = await requireRun(uid, run_id);
      const res = await upsertJob(uid, input, {
        actor: agent.name,
        runId: run_id,
        runRef: run.ref,
        runJobId: typeof run.get("jobId") === "string" ? run.get("jobId") : null,
      });
      return ok({ job_id: res.jobId, created: res.created });
    }),
  );

  server.registerTool(
    "job_set_stage",
    {
      description:
        "Move a job to a stage and record it in the job's timeline. Stages: queued, applied, screening, interview, offer, stale, closed.",
      inputSchema: {
        job_id: z.string(),
        stage: z.enum(STAGES),
        note: z.string().max(2000).optional(),
        run_id: z.string().optional().describe("Required when called from a run"),
      },
    },
    safe("job_set_stage", async ({ job_id, stage, note, run_id }) => {
      requireWrite(agent);
      if (run_id) await requireRun(uid, run_id);
      const res = await setJobStage(uid, job_id, stage, { note: note ?? null, actor: agent.name, runId: run_id ?? null });
      if (!res.found) throw new ToolError(`Job ${job_id} not found.`);
      return ok({ job_id, from: res.from, to: stage, event_id: res.eventId });
    }),
  );
}
