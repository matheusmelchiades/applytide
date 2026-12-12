import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { READ_ONLY_TOOLS } from "@/lib/domain";
import type { Agent } from "./auth";
import { registerBlockerTools } from "./tools/blockers";
import { registerJobTools } from "./tools/jobs";
import { registerProfileTools } from "./tools/profile";
import { registerRunTools } from "./tools/runs";
import { registerSiteTools } from "./tools/sites";

/** Shown on the Agents page; bump when tools change. */
export const MCP_VERSION = "0.5.0";

// Rules every agent gets on connect, whatever client it runs in. Personal
// rules (what the user never claims, their location) live in each user's
// profile document, not here, because this repository is public.
export const INSTRUCTIONS = `ApplyTide tracks the user's job applications. Every action goes through these tools.

Workflow for any routine:
1. run_start, and keep the run_id. Routines that apply or search need a profile: fill it first.
2. profile_get: the only source of facts about the user, with confirmed answers, the "never claim" list and search settings (search.skipWhen, search.sources, search.dailyTarget, search.perSiteLimit, search.discover).
3. The tracker is the only record of past work: job_list stage=queued for jobs waiting to be applied to, job_find before queuing or applying (never twice), site_get for a site's playbook, site_list for the sites already known. Finding new jobs is a hunt run: sources first, then, unless search.discover is false, known sites and the web; queue what fits with job_upsert and site_learn any new site that worked. Skip jobs that break a search.skipWhen rule, naming the rule in run_log.
4. Do the work, calling run_log at each step. Use answer_find for form questions.
5. job_upsert and job_set_stage as the job moves; site_learn for anything new about the site.
6. run_finish: ok only if the work got done (an apply, hunt or search run with no run_log steps can't finish ok), blocked if it waits on the user (with blocker_add), error if something broke. Without a browser nothing can be submitted: that run is blocked, not ok.

Rules:
- Facts about the user come only from profile_get and confirmed answers, never from documents or memory. Never generate or edit a CV: attach only a file from cv_get. Salary comes only from the profile's rates.
- Never invent facts, numbers, metrics or experience. If the profile or a confirmed answer does not cover a fact about the user, don't guess: blocker_add with the exact question and continue with other work.
- Follow the profile's "never claim" list and its location exactly.
- Passwords, verification codes, CAPTCHAs, terms, consents, government IDs and personal questions are the user's: leave the form at its furthest point, blocker_add with the link, and continue.
- Don't stop to ask what the profile's rules already answer.
- Never put passwords or codes in run_log, answer_save or any other tool.`;

const READ_ONLY_NOTE = `

This token is read-only: it can call ${READ_ONLY_TOOLS.join(", ")}. Ask the user for a read-write token to run routines.`;

/**
 * Tools receive the agent, whose uid comes from the token; no tool takes a
 * uid as input. A read-only token only gets the read tools registered, and
 * every write handler also checks access, so a write is refused either way.
 */
export function createMcpServer(agent: Agent): McpServer {
  const server = new McpServer(
    { name: "applytide", version: MCP_VERSION },
    { instructions: agent.access === "ro" ? INSTRUCTIONS + READ_ONLY_NOTE : INSTRUCTIONS },
  );
  const allowed = new Set<string>(READ_ONLY_TOOLS);
  const scoped = agent.access === "ro" ? readOnlyView(server, allowed) : server;
  registerProfileTools(scoped, agent);
  registerSiteTools(scoped, agent);
  registerJobTools(scoped, agent);
  registerBlockerTools(scoped, agent);
  registerRunTools(scoped, agent);
  return server;
}

/** A view of the server whose registerTool skips every tool not in `allowed`. */
function readOnlyView(server: McpServer, allowed: Set<string>): McpServer {
  return new Proxy(server, {
    get(target, prop, receiver) {
      if (prop === "registerTool") {
        return (name: string, ...rest: unknown[]) =>
          allowed.has(name) ? (target.registerTool as (...a: unknown[]) => unknown).call(target, name, ...rest) : undefined;
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}
