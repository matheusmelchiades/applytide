import "server-only";
import { headers } from "next/headers";

/** The MCP endpoint of this deployment, for the `claude mcp add` line. */
export async function mcpUrl(): Promise<string> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000").split(",")[0].trim();
  const safeHost = /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? host : "localhost:3000";
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() === "http" || safeHost.startsWith("localhost") ? "http" : "https";
  return `${proto}://${safeHost}/api/mcp`;
}
