import { FieldValue } from "firebase-admin/firestore";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getDb } from "@/lib/firestore";
import type { Agent } from "../auth";
import { ok, safe } from "../tool";
import { siteKey } from "../util";
import { requireRun } from "../records";

import { LEARNING_KINDS } from "@/lib/domain";

export { LEARNING_KINDS };

/**
 * The playbook an agent reads before opening a site: access, status,
 * fields, known blocks and learnings, confirmed items first.
 */
export async function buildPlaybook(input: string) {
  const db = getDb();
  const key = siteKey(input);
  const siteSnap = await db.collection("sites").doc(key).get();
  const learningsSnap = await db.collection("site_learnings").where("siteId", "==", key).get();

  const learnings = learningsSnap.docs
    .map((d) => {
      const l = d.data();
      return {
        id: d.id,
        kind: l.kind,
        text: l.text,
        confirmed: l.confirmed === true,
        // Unconfirmed items that failed twice are flagged, not hidden.
        suspect: l.confirmed !== true && Number(l.failures ?? 0) >= 2,
        evidence_run_id: l.evidenceRunId ?? null,
      };
    })
    .sort((a, b) => Number(b.confirmed) - Number(a.confirmed));

  if (!siteSnap.exists && learnings.length === 0) {
    return { site: key, known: false, note: "No playbook yet. Record what you learn with site_learn." };
  }

  const site = siteSnap.data() ?? {};
  return {
    site: key,
    known: true,
    kind: site.kind ?? null,
    status: site.status ?? "unknown",
    last_checked_at: site.lastCheckedAt ?? null,
    access: site.access ?? null,
    fields: site.fields ?? [],
    known_blocks: site.knownBlocks ?? [],
    learnings,
  };
}

export function registerSiteTools(server: McpServer, agent: Agent) {
  const db = getDb();

  server.registerTool(
    "site_get",
    {
      description:
        "Playbook for a job site or ATS (login, status, fields, known blocks, learnings). Call before opening the page.",
      inputSchema: {
        site: z.string().describe("Domain or URL, e.g. jobs.ashbyhq.com or getonbrd.com"),
      },
    },
    safe("site_get", async ({ site }) => ok(await buildPlaybook(site))),
  );

  server.registerTool(
    "site_learn",
    {
      description:
        "Record something new about a site at the end of a run: a form field, a block, or a tip. Saved as unconfirmed until Matt confirms it.",
      inputSchema: {
        run_id: z.string().describe("Run that proved this"),
        site: z.string(),
        kind: z.enum(LEARNING_KINDS),
        text: z.string().max(1000),
      },
    },
    safe("site_learn", async ({ run_id, site, kind, text }) => {
      await requireRun(run_id);
      const key = siteKey(site);

      const siteRef = db.collection("sites").doc(key);
      await siteRef.set(
        { domain: key, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );

      const ref = await db.collection("site_learnings").add({
        siteId: key,
        kind,
        text,
        evidenceRunId: run_id,
        confirmed: false,
        failures: 0,
        createdBy: agent.name,
        createdAt: FieldValue.serverTimestamp(),
      });
      return ok({ learning_id: ref.id, site: key });
    }),
  );
}
