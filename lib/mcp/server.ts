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
export const MCP_VERSION = "0.2.0";

// Rules every agent gets on connect, whatever client it runs in. Personal
// rules (what the user never claims, their location) live in each user's
// profile document, not here, because this repository is public.
export const INSTRUCTIONS = `ApplyTide tracks the user's job applications. Every action goes through these tools.

Workflow for any routine:
1. run_start, and keep the run_id.
2. profile_get, site_get for the site, job_find before applying (never apply twice).
3. Do the work, calling run_log at each step. Use answer_find for form questions.
4. job_upsert and job_set_stage as the job moves; site_learn for anything new about the site.
5. run_finish with ok, blocked or error.

Rules:
- Never invent facts, numbers, metrics or experience. If the profile or a confirmed answer does not cover a question, stop and ask the user (blocker_add), do not guess.
- Follow the profile's "never claim" list and its location exactly.
- Passwords, verification codes, CAPTCHAs, terms of use and personal questions are the user's: record a blocker and continue with other work.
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
