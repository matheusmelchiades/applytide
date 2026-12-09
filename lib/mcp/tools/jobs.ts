import { FieldValue } from "firebase-admin/firestore";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getDb } from "@/lib/firestore";
import type { Agent } from "../auth";
import { ok, safe, ToolError } from "../tool";
import { normalizeText, urlKey } from "../util";
import { requireRun } from "../records";

export const STAGES = ["queued", "applied", "screening", "interview", "offer", "stale", "closed"] as const;

function summary(id: string, d: FirebaseFirestore.DocumentData) {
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

export function registerJobTools(server: McpServer, agent: Agent) {
  const db = getDb();
  const jobs = db.collection("jobs");

  async function findExisting(url?: string, company?: string, title?: string) {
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

  server.registerTool(
    "job_find",
    {
      description:
        "Check whether a job is already tracked, by link or by company + title. Call before applying to avoid duplicates. With only company, lists that company's jobs.",
      inputSchema: {
        url: z.string().optional(),
        company: z.string().optional(),
        title: z.string().optional(),
      },
    },
    safe("job_find", async ({ url, company, title }) => {
      if (!url && !company) throw new ToolError("Pass url, or company (optionally with title).");

      let docs = await findExisting(url, company, title);
      if (!docs.length && company && !title) {
        docs = (await jobs.where("companyKey", "==", normalizeText(company)).limit(20).get()).docs;
      }
      return ok({ found: docs.length > 0, jobs: docs.map((d) => summary(d.id, d.data())) });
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
        title: z.string(),
        company: z.string(),
        url: z.string().url().optional(),
        channel: z.string().optional().describe("Where it came from, e.g. LinkedIn, Get on Board, Ashby"),
        region: z.string().optional().describe("e.g. LATAM, Europe, US, Worldwide"),
        salary: z.string().optional().describe("As written in the posting; never invent"),
        rating: z.number().int().min(1).max(5).optional().describe("Fit, 1 to 5 stars"),
        weak_points: z.array(z.string()).optional().describe("Requirements Matt does not meet"),
        notes: z.string().optional(),
      },
    },
    safe("job_upsert", async (input) => {
      const run = await requireRun(input.run_id);
      // A run started before the job existed gets linked to it, so run_get can show the job.
      const linkRun = async (jobId: string) => {
        if (!run.get("jobId")) await run.ref.update({ jobId });
      };

      const fields: Record<string, unknown> = {
        title: input.title,
        company: input.company,
        titleKey: normalizeText(input.title),
        companyKey: normalizeText(input.company),
        updatedAt: FieldValue.serverTimestamp(),
        lastRunId: input.run_id,
      };
      if (input.url) {
        fields.url = input.url;
        fields.urlKey = urlKey(input.url);
      }
      for (const key of ["channel", "region", "salary", "rating", "notes"] as const) {
        if (input[key] !== undefined) fields[key] = input[key];
      }
      if (input.weak_points) fields.weakPoints = input.weak_points;

      let ref: FirebaseFirestore.DocumentReference | undefined;
      if (input.job_id) {
        ref = jobs.doc(input.job_id);
        if (!(await ref.get()).exists) throw new ToolError(`Job ${input.job_id} not found.`);
      } else {
        ref = (await findExisting(input.url, input.company, input.title))[0]?.ref;
      }

      if (ref) {
        await ref.update(fields);
        await linkRun(ref.id);
        return ok({ job_id: ref.id, created: false });
      }

      const created = await jobs.add({
        ...fields,
        stage: "queued",
        createdAt: FieldValue.serverTimestamp(),
        createdBy: agent.name,
      });
      await db.collection("events").add({
        jobId: created.id,
        type: "created",
        actor: agent.name,
        note: null,
        runId: input.run_id,
        at: FieldValue.serverTimestamp(),
      });
      await linkRun(created.id);
      return ok({ job_id: created.id, created: true });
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
        note: z.string().optional(),
        run_id: z.string().optional().describe("Required when called from a run"),
      },
    },
    safe("job_set_stage", async ({ job_id, stage, note, run_id }) => {
      if (run_id) await requireRun(run_id);
      const ref = jobs.doc(job_id);
      const snap = await ref.get();
      if (!snap.exists) throw new ToolError(`Job ${job_id} not found.`);

      const from = snap.get("stage");
      const now = FieldValue.serverTimestamp();
      const update: Record<string, unknown> = { stage, updatedAt: now };
      if (stage === "applied" && !snap.get("appliedAt")) update.appliedAt = now;

      const batch = db.batch();
      batch.update(ref, update);
      const eventRef = db.collection("events").doc();
      batch.set(eventRef, {
        jobId: job_id,
        type: stage === "applied" ? "sent" : "stage",
        from,
        to: stage,
        actor: agent.name,
        note: note ?? null,
        runId: run_id ?? null,
        at: now,
      });
      await batch.commit();
      return ok({ job_id, from, to: stage, event_id: eventRef.id });
    }),
  );
}
