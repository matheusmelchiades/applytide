import "server-only";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { requireRun } from "@/lib/data/runs";
import { buildPlaybook, learnSite, siteDirectory } from "@/lib/data/sites";
import { LEARNING_KINDS } from "@/lib/domain";
import type { Agent } from "../auth";
import { ok, requireWrite, safe } from "../tool";

export function registerSiteTools(server: McpServer, agent: Agent) {
  const { uid } = agent;

  server.registerTool(
    "site_get",
    {
      description:
        "Playbook for a job site or ATS (login, status, fields, known blocks, learnings). Call before opening the page.",
      inputSchema: {
        site: z.string().max(500).describe("Domain or URL, e.g. jobs.ashbyhq.com or getonbrd.com"),
      },
    },
    safe("site_get", async ({ site }) => ok(await buildPlaybook(uid, site))),
  );

  server.registerTool(
    "site_list",
    {
      description:
        "Every job site or ATS already known in ApplyTide, with its status, known blocks and a few tips, most proven first. Use it to pick where to look for jobs before searching the web.",
      inputSchema: {},
    },
    safe("site_list", async () => {
      const sites = await siteDirectory(uid);
      return ok({ count: sites.length, sites });
    }),
  );

  server.registerTool(
    "site_learn",
    {
      description:
        "Record something new about a site at the end of a run: a form field, a block, or a tip. Saved as unconfirmed until the user confirms it.",
      inputSchema: {
        run_id: z.string().describe("Run that proved this"),
        site: z.string().max(500),
        kind: z.enum(LEARNING_KINDS),
        text: z.string().max(1000),
      },
    },
    safe("site_learn", async ({ run_id, site, kind, text }) => {
      requireWrite(agent);
      await requireRun(uid, run_id);
      const { learningId, site: key } = await learnSite(uid, { runId: run_id, site, kind, text }, agent.name);
      return ok({ learning_id: learningId, site: key });
    }),
  );
}
