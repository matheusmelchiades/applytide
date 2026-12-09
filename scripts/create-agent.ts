/**
 * Create an MCP access token for one agent (Claude Code, a scheduled task, ...).
 * The token is printed once; only its SHA-256 hash is stored in Firestore.
 *
 *   npm run agent:create -- "claude-code"
 *
 * Needs FIREBASE_SERVICE_ACCOUNT_BASE64 (or FIRESTORE_EMULATOR_HOST) in the env.
 */
import { createAgent } from "../lib/mcp/auth";

async function main() {
  const name = process.argv[2]?.trim();
  if (!name) {
    console.error('Usage: npm run agent:create -- "<agent name>"');
    process.exit(1);
  }
  const { token, id } = await createAgent(name);
  console.log(`Agent "${name}" created (id ${id.slice(0, 12)}…).`);
  console.log("Token (shown once, store it in your MCP client config):");
  console.log(token);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
