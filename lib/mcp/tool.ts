import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { plain } from "./util";

/** An error the agent should see verbatim (bad input, missing record). */
export class ToolError extends Error {}

export function ok(data: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(plain(data), null, 2) }] };
}

/** Wrap a handler so unexpected errors never leak stacks or internals. */
export function safe<A>(name: string, fn: (args: A) => Promise<CallToolResult>) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return await fn(args);
    } catch (error) {
      if (error instanceof ToolError) {
        return { isError: true, content: [{ type: "text", text: error.message }] };
      }
      console.error(`mcp tool ${name} failed`, error);
      return { isError: true, content: [{ type: "text", text: `${name} failed. Check the server logs.` }] };
    }
  };
}
