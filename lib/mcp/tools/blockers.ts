import { FieldValue } from "firebase-admin/firestore";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getDb } from "@/lib/firestore";
import type { Agent } from "../auth";
import { ok, safe, ToolError } from "../tool";
import { requireRun } from "../records";

export function registerBlockerTools(server: McpServer, agent: Agent) {
  const db = getDb();

  server.registerTool(
    "blocker_add",
    {
      description:
        "Add an item to Matt's 'Needs you' list when only he can continue: password, CAPTCHA, verification code, terms of use, video, personal question.",
      inputSchema: {
        run_id: z.string(),
        what: z.string().describe("What Matt has to do, in one sentence"),
        job_id: z.string().optional(),
        link: z.string().url().optional(),
        due_date: z.string().date().optional().describe("YYYY-MM-DD, only if the site states a deadline"),
      },
    },
    safe("blocker_add", async ({ run_id, what, job_id, link, due_date }) => {
      await requireRun(run_id);
      if (job_id && !(await db.collection("jobs").doc(job_id).get()).exists) {
        throw new ToolError(`Job ${job_id} not found.`);
      }
      const ref = await db.collection("blockers").add({
        what,
        jobId: job_id ?? null,
        link: link ?? null,
        dueDate: due_date ?? null,
        status: "open",
        runId: run_id,
        createdBy: agent.name,
        createdAt: FieldValue.serverTimestamp(),
        doneAt: null,
      });
      return ok({ blocker_id: ref.id });
    }),
  );

  server.registerTool(
    "blocker_done",
    {
      description: "Mark a 'Needs you' item as done.",
      inputSchema: { blocker_id: z.string(), note: z.string().optional() },
    },
    safe("blocker_done", async ({ blocker_id, note }) => {
      const ref = db.collection("blockers").doc(blocker_id);
      const snap = await ref.get();
      if (!snap.exists) throw new ToolError(`Blocker ${blocker_id} not found.`);
      if (snap.get("status") === "done") return ok({ blocker_id, status: "done", changed: false });

      await ref.update({
        status: "done",
        doneAt: FieldValue.serverTimestamp(),
        doneBy: agent.name,
        doneNote: note ?? null,
      });
      return ok({ blocker_id, status: "done", changed: true });
    }),
  );
}
