import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { agentFromRequest } from "@/lib/mcp/auth";
import { createMcpServer } from "@/lib/mcp/server";

// Stateless Streamable HTTP: each POST gets its own server and transport,
// which fits serverless functions (no session to keep between requests).
export async function POST(request: Request) {
  let agent;
  try {
    agent = await agentFromRequest(request);
  } catch (error) {
    console.error("mcp auth lookup failed", error);
    return jsonRpcError(500, -32603, "Internal error");
  }
  if (!agent) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="applytide"' },
    });
  }

  const server = createMcpServer(agent);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}

// No server-initiated streams or sessions in stateless mode.
export async function GET() {
  return jsonRpcError(405, -32000, "Method not allowed");
}

export async function DELETE() {
  return jsonRpcError(405, -32000, "Method not allowed");
}

function jsonRpcError(status: number, code: number, message: string) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code, message }, id: null }), {
    status,
    headers: { "content-type": "application/json", ...(status === 405 ? { allow: "POST" } : {}) },
  });
}
