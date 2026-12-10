/**
 * Create an MCP access token for one agent of one user. Most people create
 * tokens on the Agents page; this is for setup and scripts.
 * The token is printed once; only its SHA-256 hash is stored in Firestore.
 *
 *   npm run agent:create -- <uid> "claude-code" [rw|ro]
 *
 * Needs FIREBASE_SERVICE_ACCOUNT_BASE64 (or FIRESTORE_EMULATOR_HOST) in the env.
 */
import { createAgent, isAccess } from "../lib/data/agents";
import { isUid, userRef } from "../lib/data/db";

async function main() {
  const [uid, rawName, rawAccess = "rw"] = process.argv.slice(2).map((a) => a.trim());
  const name = rawName?.slice(0, 80);
  if (!isUid(uid) || !name || !isAccess(rawAccess)) {
    console.error('Usage: npm run agent:create -- <uid> "<agent name>" [rw|ro]');
    process.exit(1);
  }
  if (!(await userRef(uid).get()).exists) {
    console.error(`No user ${uid}. They must sign in to the app once first.`);
    process.exit(1);
  }
  const { token, id } = await createAgent(uid, name, rawAccess);
  console.log(`Agent "${name}" (${rawAccess}) created for ${uid} (id ${id.slice(0, 12)}…).`);
  console.log("Token (shown once, store it in your MCP client config):");
  console.log(token);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
