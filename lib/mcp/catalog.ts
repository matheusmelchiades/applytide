import "server-only";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { READ_ONLY_TOOLS } from "@/lib/domain";
import { createMcpServer } from "./server";

export type ToolParam = { name: string; type: string; required: boolean; description: string | null };
export type ToolInfo = { name: string; description: string; readOnly: boolean; params: ToolParam[] };

/** Groups shown on the Agents page, in order. A tool missing here lands in "other". */
export const TOOL_GROUPS = {
  profile: ["profile_get", "cv_get", "answer_find", "answer_save"],
  sites: ["site_get", "site_list", "site_learn"],
  jobs: ["job_find", "job_list", "job_upsert", "job_set_stage"],
  blockers: ["blocker_add", "blocker_done"],
  runs: ["run_start", "run_log", "run_finish", "run_get"],
} as const;

type JsonSchema = { type?: string | string[]; enum?: unknown[]; format?: string; items?: JsonSchema; description?: string; anyOf?: JsonSchema[] };

function typeOf(s: JsonSchema): string {
  if (s.enum) return s.enum.map(String).join(" | ");
  if (s.anyOf) return s.anyOf.map(typeOf).join(" | ");
  const t = Array.isArray(s.type) ? s.type.join(" | ") : (s.type ?? "any");
  if (t === "array" && s.items) return `${typeOf(s.items)}[]`;
  if (t === "object") return "object";
  return s.format ? `${t} (${s.format})` : t;
}

let cached: Promise<ToolInfo[]> | null = null;

/**
 * The tools the MCP server registers, read through a real MCP client over an
 * in-memory transport, so the catalog can't drift from the server. Listing
 * tools runs no handler and touches no data; the uid below is never used.
 */
export function toolCatalog(): Promise<ToolInfo[]> {
  cached ??= (async () => {
    const server = createMcpServer({ id: "catalog", uid: "catalog", name: "catalog", access: "rw" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "applytide-catalog", version: "1.0.0" });
    await Promise.all([server.connect(a), client.connect(b)]);
    try {
      const { tools } = await client.listTools();
      const ro = new Set<string>(READ_ONLY_TOOLS);
      return tools.map((tool) => {
        const props = (tool.inputSchema.properties ?? {}) as Record<string, JsonSchema>;
        const required = new Set(tool.inputSchema.required ?? []);
        return {
          name: tool.name,
          description: tool.description ?? "",
          readOnly: ro.has(tool.name),
          params: Object.entries(props).map(([name, s]) => ({ name, type: typeOf(s), required: required.has(name), description: s.description ?? null })),
        };
      });
    } finally {
      await client.close();
      await server.close();
    }
  })().catch((error) => {
    cached = null;
    throw error;
  });
  return cached;
}
