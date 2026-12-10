import "server-only";
import { agentFromToken, type McpAgent } from "@/lib/data/agents";

export type Agent = McpAgent;

/** The agent behind `Authorization: Bearer at_…`, with the uid it acts for, or null. */
export async function agentFromRequest(request: Request): Promise<Agent | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return token ? agentFromToken(token) : null;
}
