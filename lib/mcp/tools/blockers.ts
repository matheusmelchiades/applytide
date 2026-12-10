import "server-only";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { addBlocker, markBlockerDone } from "@/lib/data/blockers";
import { requireRun } from "@/lib/data/runs";
import type { Agent } from "../auth";
import { ok, requireWrite, safe, ToolError } from "../tool";

export function registerBlockerTools(server: McpServer, agent: Agent) {
  const { uid } = agent;

  server.registerTool(
    "blocker_add",
    {
      description:
        "Add an item to the user's 'Needs you' list when only they can continue: password, CAPTCHA, verification code, terms of use, video, personal question.",
      inputSchema: {
        run_id: z.string(),
        what: z.string().max(1000).describe("What the user has to do, in one sentence"),
        job_id: z.string().optional(),
        link: z.string().url().max(2000).optional(),
        due_date: z.string().date().optional().describe("YYYY-MM-DD, only if the site states a deadline"),
      },
    },
    safe("blocker_add", async ({ run_id, what, job_id, link, due_date }) => {
      requireWrite(agent);
      await requireRun(uid, run_id);
      const id = await addBlocker(uid, { runId: run_id, what, jobId: job_id, link, dueDate: due_date }, agent.name);
      return ok({ blocker_id: id });
    }),
  );

  server.registerTool(
    "blocker_done",
    {
      description: "Mark a 'Needs you' item as done.",
      inputSchema: { blocker_id: z.string(), note: z.string().max(1000).optional() },
    },
    safe("blocker_done", async ({ blocker_id, note }) => {
      requireWrite(agent);
      const res = await markBlockerDone(uid, blocker_id, agent.name, note ?? null);
      if (!res.ok) throw new ToolError(`Blocker ${blocker_id} not found.`);
      return ok({ blocker_id, status: "done", changed: res.changed });
    }),
  );
}
