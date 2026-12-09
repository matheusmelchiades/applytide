import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Agent } from "./auth";
import { registerBlockerTools } from "./tools/blockers";
import { registerJobTools } from "./tools/jobs";
import { registerProfileTools } from "./tools/profile";
import { registerRunTools } from "./tools/runs";
import { registerSiteTools } from "./tools/sites";

// Rules every agent gets on connect, whatever client it runs in.
// Personal rules (what Matt never claims, his location) live in the
// profile document, not here, because this repository is public.
export const INSTRUCTIONS = `ApplyTide tracks Matt's job applications. Every action goes through these tools.

Workflow for any routine:
1. run_start, and keep the run_id.
2. profile_get, site_get for the site, job_find before applying (never apply twice).
3. Do the work, calling run_log at each step. Use answer_find for form questions.
4. job_upsert and job_set_stage as the job moves; site_learn for anything new about the site.
5. run_finish with ok, blocked or error.

Rules:
- Never invent facts, numbers, metrics or experience. If the profile or a confirmed answer does not cover a question, stop and ask Matt (blocker_add), do not guess.
- Follow the profile's "never claim" list and its location exactly.
- Passwords, verification codes, CAPTCHAs, terms of use and personal questions are Matt's: record a blocker and continue with other work.
- Never put passwords or codes in run_log, answer_save or any other tool.`;

export function createMcpServer(agent: Agent): McpServer {
  const server = new McpServer(
    { name: "applytide", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );
  registerProfileTools(server, agent);
  registerSiteTools(server, agent);
  registerJobTools(server, agent);
  registerBlockerTools(server, agent);
  registerRunTools(server, agent);
  return server;
}
