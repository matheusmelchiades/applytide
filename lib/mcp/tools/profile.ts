import "server-only";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { findAnswers, saveAnswer } from "@/lib/data/answers";
import { getProfileRaw } from "@/lib/data/profile";
import { requireRun } from "@/lib/data/runs";
import type { Agent } from "../auth";
import { ok, requireWrite, safe, ToolError } from "../tool";

export function registerProfileTools(server: McpServer, agent: Agent) {
  const { uid } = agent;

  server.registerTool(
    "profile_get",
    {
      description:
        "The user's profile: contact, location, salary expectations, CVs, years per technology, the 'never claim' list and search settings (search.skipWhen rules, search.sources in priority order, search.dailyTarget, search.perSiteLimit, search.discover: may it look beyond the sources). Read it before any routine.",
      inputSchema: {},
    },
    safe("profile_get", async () => {
      const profile = await getProfileRaw(uid);
      if (!profile) throw new ToolError("Profile is empty. Ask the user to fill it in before applying; do not guess.");
      return ok(profile);
    }),
  );

  server.registerTool(
    "answer_find",
    {
      description:
        "Find the saved answer closest to a form question. Returns the answer, where it came from and whether the user confirmed it. Unconfirmed or low-score answers need care.",
      inputSchema: {
        question: z.string().max(2000),
        site: z.string().max(500).optional().describe("Domain of the form; answers saved for this site rank higher"),
      },
    },
    safe("answer_find", async ({ question, site }) => {
      const matches = await findAnswers(uid, question, site);
      if (!matches.length) return ok({ found: false, note: "No saved answer. Ask the user, then save it with answer_save." });
      return ok({ found: true, matches });
    }),
  );

  server.registerTool(
    "answer_save",
    {
      description:
        "Save a reusable answer, or record that an answer was used on a job. Only the user can confirm; answers saved by agents start unconfirmed. Never save passwords or codes.",
      inputSchema: {
        question: z.string().max(2000),
        answer: z.string().max(10000),
        site: z.string().max(500).optional(),
        answer_id: z.string().optional().describe("Update this answer instead of creating one"),
        used_on_job_id: z.string().optional().describe("Record that this answer was sent on this job"),
        run_id: z.string().optional(),
      },
    },
    safe("answer_save", async ({ question, answer, site, answer_id, used_on_job_id, run_id }) => {
      requireWrite(agent);
      if (run_id) await requireRun(uid, run_id);
      const saved = await saveAnswer(
        uid,
        { question, answer, site, answerId: answer_id, usedOnJobId: used_on_job_id, runId: run_id },
        agent.name,
      );
      return ok({ answer_id: saved.answerId, confirmed: saved.confirmed });
    }),
  );
}
