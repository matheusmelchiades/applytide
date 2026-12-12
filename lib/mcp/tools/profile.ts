import "server-only";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { findAnswers, saveAnswer } from "@/lib/data/answers";
import { cvFileBase64, cvFileLink, listCvFiles } from "@/lib/data/cvs";
import { isDocId } from "@/lib/data/db";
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
      // CV files: name and id only; the file itself comes from cv_get.
      const { cvFiles, ...rest } = profile;
      const files = Array.isArray(cvFiles)
        ? cvFiles.map((f) => ({ cv_id: f?.id, name: f?.name, note: f?.note ?? "", size: f?.size }))
        : [];
      return ok(files.length ? { ...rest, cvFiles: files } : rest);
    }),
  );

  server.registerTool(
    "cv_get",
    {
      description:
        "The user's CV files. Without cv_id, lists them with a download link each (valid 15 minutes). With cv_id and as=base64, returns that file's bytes for agents that can't download. Attach only these files; never generate or edit a CV.",
      inputSchema: {
        cv_id: z.string().optional(),
        as: z.enum(["link", "base64"]).optional().describe("Default link"),
      },
    },
    safe("cv_get", async ({ cv_id, as }) => {
      const files = await listCvFiles(uid);
      if (!files.length) {
        throw new ToolError("No CV file in the profile. Don't generate one: blocker_add asking the user to upload a CV in Profile.");
      }
      const chosen = cv_id ? files.filter((f) => f.id === cv_id) : files;
      if (cv_id && (!isDocId(cv_id) || !chosen.length)) throw new ToolError(`CV ${cv_id} not found. Call cv_get without cv_id to list them.`);
      if (as === "base64") {
        if (!cv_id) throw new ToolError("as=base64 needs a cv_id.");
        const f = chosen[0];
        return ok({ cv_id: f.id, name: f.name, filename: `${f.name}.pdf`, content_type: "application/pdf", base64: await cvFileBase64(uid, f.id) });
      }
      const cvs = await Promise.all(
        chosen.map(async (f) => {
          const link = await cvFileLink(uid, f.id);
          return { cv_id: f.id, name: f.name, note: f.note, size: f.size, filename: `${f.name}.pdf`, download_url: link?.url, expires_at: link?.expiresAt };
        }),
      );
      return ok({ cvs });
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
