/**
 * One-off move from the single-user layout (top-level collections) to the
 * multi-user one (users/{uid}/…). Copies every document, keeping its id, into
 * the given user's workspace and links existing agent tokens to that user.
 *
 *   npm run migrate:user -- <uid> [--dry-run]
 *
 * - The user must have signed in once (users/{uid} exists). Run it before
 *   filling in the profile on /welcome, or the old profile is kept aside.
 * - Safe to re-run: a document already present under users/{uid} is never
 *   overwritten, and agents already linked are left alone.
 * - Deletes nothing. Remove the old top-level collections yourself once
 *   you've checked the app.
 * - Writes made from the old app were recorded with the actor "matt"; the copy
 *   records them as the generic user actor, so the app shows them as "You".
 */
import type { DocumentData } from "firebase-admin/firestore";
import { agentsCol, batch, isUid, legacyCol, USER_COLLECTIONS, userCol, userRef } from "../lib/data/db";
import { USER_ACTOR } from "../lib/domain";

const LEGACY_ACTOR = "matt";
const ACTOR_FIELDS = ["actor", "doneBy", "confirmedBy", "updatedBy", "createdBy"];
const CHUNK = 300;

function relabel(data: DocumentData): DocumentData {
  const out = { ...data };
  for (const f of ACTOR_FIELDS) if (out[f] === LEGACY_ACTOR) out[f] = USER_ACTOR;
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const uid = args.find((a) => !a.startsWith("--"))?.trim();
  if (!isUid(uid)) {
    console.error("Usage: npm run migrate:user -- <uid> [--dry-run]");
    process.exit(1);
  }
  const user = await userRef(uid).get();
  if (!user.exists) {
    console.error(`No user ${uid}. Sign in to the app once with that account, then run this again.`);
    process.exit(1);
  }
  console.log(`${dryRun ? "[dry run] " : ""}Migrating into users/${uid} (${user.get("email") ?? "no email"})`);

  for (const name of USER_COLLECTIONS) {
    const source = await legacyCol(name).get();
    let copied = 0;
    let skipped = 0;
    for (let i = 0; i < source.docs.length; i += CHUNK) {
      const chunk = source.docs.slice(i, i + CHUNK);
      const target = userCol(uid, name);
      const existing = await target.firestore.getAll(...chunk.map((d) => target.doc(d.id)));
      const b = batch();
      let writes = 0;
      chunk.forEach((d, j) => {
        if (existing[j].exists) {
          skipped++;
          return;
        }
        b.set(target.doc(d.id), relabel(d.data()));
        writes++;
      });
      if (writes && !dryRun) await b.commit();
      copied += writes;
    }
    console.log(`  ${name}: ${copied} copied, ${skipped} already there`);
  }

  const agents = await agentsCol().get();
  let linked = 0;
  let others = 0;
  for (const d of agents.docs) {
    const owner = d.get("uid");
    if (owner === uid) continue;
    if (owner) {
      others++;
      continue;
    }
    if (!dryRun) await d.ref.update({ uid });
    linked++;
  }
  console.log(`  agents: ${linked} linked to ${uid}${others ? `, ${others} of other users left alone` : ""}`);
  console.log(dryRun ? "Dry run: nothing was written." : "Done. Nothing was deleted.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
