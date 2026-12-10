import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { DataError } from "@/lib/data/util";
import { plain } from "./util";

/** An error the agent should see verbatim (bad input, missing record). */
export { DataError as ToolError };

export function ok(data: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(plain(data), null, 2) }] };
}

/** Wrap a handler so unexpected errors never leak stacks or internals. */
export function safe<A>(name: string, fn: (args: A) => Promise<CallToolResult>) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return await fn(args);
    } catch (error) {
      if (error instanceof DataError) {
        return { isError: true, content: [{ type: "text", text: error.message }] };
      }
      console.error(`mcp tool ${name} failed`, error);
      return { isError: true, content: [{ type: "text", text: `${name} failed. Check the server logs.` }] };
    }
  };
}

/** Second line of defence behind the read-only registration in server.ts. */
export function requireWrite(agent: { access: "rw" | "ro" }) {
  if (agent.access !== "rw") throw new DataError("This token is read-only.");
}
