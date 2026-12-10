/**
 * Revoke an agent's token. Pass the id prefix printed by agent:create.
 *
 *   npm run agent:disable -- <id prefix>
 */
import { agentsCol } from "../lib/data/db";

async function main() {
  const prefix = process.argv[2]?.trim();
  if (!prefix || prefix.length < 8 || !/^[a-f0-9]+$/.test(prefix)) {
    console.error("Usage: npm run agent:disable -- <id prefix, at least 8 hex chars>");
    process.exit(1);
  }
  const snap = await agentsCol().get();
  const matches = snap.docs.filter((d) => d.id.startsWith(prefix));
  if (matches.length !== 1) {
    console.error(`Expected one agent with id starting ${prefix}, found ${matches.length}.`);
    process.exit(1);
  }
  await matches[0].ref.update({ disabled: true });
  console.log(`Agent "${matches[0].get("name")}" disabled.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
