import { FieldValue } from "firebase-admin/firestore";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getDb } from "@/lib/firestore";
import type { Agent } from "../auth";
import { ok, safe, ToolError } from "../tool";
import { keywords, similarity, siteKey } from "../util";
import { requireRun } from "../records";

const MIN_SCORE = 0.25;

export function registerProfileTools(server: McpServer, agent: Agent) {
  const db = getDb();

  server.registerTool(
    "profile_get",
    {
      description:
        "Matt's profile: contact, location, salary expectations, CVs, years per technology, standard answers and the 'never claim' list. Read it before filling any form.",
      inputSchema: {},
    },
    safe("profile_get", async () => {
      const snap = await db.collection("profile").doc("main").get();
      if (!snap.exists) {
        throw new ToolError("Profile is empty. Ask Matt to fill it in before applying; do not guess.");
      }
      return ok(snap.data());
    }),
  );

  server.registerTool(
    "answer_find",
    {
      description:
        "Find the saved answer closest to a form question. Returns the answer, where it came from and whether Matt confirmed it. Unconfirmed or low-score answers need care.",
      inputSchema: {
        question: z.string(),
        site: z.string().optional().describe("Domain of the form; answers saved for this site rank higher"),
      },
    },
    safe("answer_find", async ({ question, site }) => {
      const words = keywords(question);
      const key = site ? siteKey(site) : null;
      const snap = await db.collection("answers").limit(1000).get();

      const ranked = snap.docs
        .map((d) => {
          const a = d.data();
          let score = similarity(words, a.keywords ?? []);
          if (key && a.site === key) score += 0.1;
          return { d, a, score };
        })
        .filter((r) => r.score >= MIN_SCORE)
        .sort((x, y) => y.score - x.score || Number(y.a.confirmed) - Number(x.a.confirmed))
        .slice(0, 3);

      if (!ranked.length) {
        return ok({ found: false, note: "No saved answer. Ask Matt, then save it with answer_save." });
      }
      return ok({
        found: true,
        matches: ranked.map(({ d, a, score }) => ({
          answer_id: d.id,
          question: a.question,
          answer: a.answer,
          confirmed: a.confirmed === true,
          site: a.site ?? null,
          source: a.createdBy ?? null,
          times_used: a.usedCount ?? 0,
          score: Math.round(score * 100) / 100,
        })),
      });
    }),
  );

  server.registerTool(
    "answer_save",
    {
      description:
        "Save a reusable answer, or record that an answer was used on a job. Only Matt can confirm; answers saved by agents start unconfirmed. Never save passwords or codes.",
      inputSchema: {
        question: z.string(),
        answer: z.string(),
        site: z.string().optional(),
        answer_id: z.string().optional().describe("Update this answer instead of creating one"),
        used_on_job_id: z.string().optional().describe("Record that this answer was sent on this job"),
        run_id: z.string().optional(),
      },
    },
    safe("answer_save", async ({ question, answer, site, answer_id, used_on_job_id, run_id }) => {
      if (run_id) await requireRun(run_id);
      const answers = db.collection("answers");
      const usage = used_on_job_id
        ? { usedCount: FieldValue.increment(1), usedInJobs: FieldValue.arrayUnion(used_on_job_id) }
        : {};

      if (answer_id) {
        const ref = answers.doc(answer_id);
        const snap = await ref.get();
        if (!snap.exists) throw new ToolError(`Answer ${answer_id} not found.`);
        const changed = snap.get("answer") !== answer;
        await ref.update({
          question,
          answer,
          keywords: keywords(question),
          // Editing the text of a confirmed answer needs Matt to confirm it again.
          ...(changed ? { confirmed: false } : {}),
          updatedAt: FieldValue.serverTimestamp(),
          updatedBy: agent.name,
          ...usage,
        });
        return ok({ answer_id, confirmed: changed ? false : snap.get("confirmed") === true });
      }

      const ref = await answers.add({
        question,
        answer,
        keywords: keywords(question),
        site: site ? siteKey(site) : null,
        confirmed: false,
        usedCount: used_on_job_id ? 1 : 0,
        usedInJobs: used_on_job_id ? [used_on_job_id] : [],
        createdBy: agent.name,
        runId: run_id ?? null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return ok({ answer_id: ref.id, confirmed: false });
    }),
  );
}
