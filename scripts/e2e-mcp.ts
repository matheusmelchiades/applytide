/**
 * End-to-end check of /api/mcp with a real MCP client, using fictional data.
 * Runs only against the Firestore emulator because it writes test records.
 * Covers the full tool flow for one user, then checks that another user's
 * token can't read or change that data (even with its ids), and that a
 * read-only token can't write.
 *
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run start   # in one terminal
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 MCP_URL=http://localhost:3000/api/mcp npm run test:mcp
 */
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { FieldValue } from "firebase-admin/firestore";
import { createAgent, newAgentToken, revokeAgent } from "../lib/data/agents";
import { addCvFile, removeCvFile } from "../lib/data/cvs";
import { agentsCol, userCol, userRef } from "../lib/data/db";
import { READ_ONLY_TOOLS } from "../lib/domain";
import { sha256 } from "../lib/mcp/util";

const MCP_URL = process.env.MCP_URL ?? "http://localhost:3000/api/mcp";

type Result = { isError?: boolean; content: { type: string; text?: string }[] };

let passed = 0;
function check(name: string, condition: boolean, detail?: unknown) {
  assert.ok(condition, `${name}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
  passed++;
  console.log(`  ✓ ${name}`);
}

async function main() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("Refusing to run: set FIRESTORE_EMULATOR_HOST. This test writes data.");
  }

  // 1. Auth
  const noToken = await fetch(MCP_URL, { method: "POST", body: "{}" });
  check("rejects requests without a token", noToken.status === 401);
  const badToken = await fetch(MCP_URL, {
    method: "POST",
    headers: { authorization: "Bearer at_not_a_real_token" },
    body: "{}",
  });
  check("rejects unknown tokens", badToken.status === 401);

  // Two fictional users with their own workspaces, and their tokens.
  const stamp = Date.now();
  const uidA = `e2e-a-${stamp}`;
  const uidB = `e2e-b-${stamp}`;
  for (const [uid, name] of [[uidA, "Test User A"], [uidB, "Test User B"]]) {
    await userRef(uid).set({ email: `${uid}@example.com`, name, createdAt: FieldValue.serverTimestamp(), lastSeenAt: null });
  }
  const tokenA = (await createAgent(uidA, "e2e-test")).token;
  const tokenB = (await createAgent(uidB, "e2e-other-user")).token;
  const tokenRo = (await createAgent(uidA, "e2e-read-only", "ro")).token;

  // A token from the single-user version that the migration hasn't linked yet.
  const legacy = newAgentToken();
  await agentsCol().doc(sha256(legacy)).set({ name: "legacy", disabled: false, createdAt: FieldValue.serverTimestamp() });
  const unlinked = await fetch(MCP_URL, { method: "POST", headers: { authorization: `Bearer ${legacy}` }, body: "{}" });
  check("tokens not linked to a user are rejected", unlinked.status === 401);

  const { client, call } = await connect(tokenA);

  // 2. Discovery
  const instructions = client.getInstructions() ?? "";
  check("sends workflow instructions", instructions.includes("run_start"));
  check("instructions name no person", !/\bmatt\b/i.test(instructions) && instructions.includes("the user"));
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  check("exposes 17 tools", names.length === 17, names);

  // 3. Profile
  const empty = await call("profile_get");
  check("empty profile tells the agent to ask", empty.isError && empty.text.includes("Ask the user"));
  const applyNoProfile = await call("run_start", { kind: "apply" });
  check("apply runs need a profile", applyNoProfile.isError && applyNoProfile.text.includes("Profile is empty"));
  const searchNoProfile = await call("run_start", { kind: "search" });
  check("search runs need a profile", searchNoProfile.isError && searchNoProfile.text.includes("Profile is empty"));
  const huntNoProfile = await call("run_start", { kind: "hunt" });
  check("hunt runs need a profile", huntNoProfile.isError && huntNoProfile.text.includes("Profile is empty"));
  const syncNoProfile = await call("run_start", { kind: "sync" });
  check("sync runs work without a profile", !syncNoProfile.isError && typeof syncNoProfile.data.run_id === "string");
  // Remove it so the run counts checked further down stay as they were.
  await userCol(uidA, "runs").doc(String(syncNoProfile.data.run_id)).delete();
  await userCol(uidA, "profile").doc("main").set({ name: "Test User", location: "Testville" });
  await userCol(uidB, "profile").doc("main").set({ name: "Other Test User", location: "Elsewhere" });
  const profile = await call("profile_get");
  check("profile_get returns the profile", profile.data.name === "Test User");

  // 4. A full apply run. A unique fake domain keeps repeated runs independent.
  const domain = `ats-${stamp}.example.com`;
  const run = await call("run_start", { kind: "apply", site: `https://${domain}/acme-test/123` });
  const runId = run.data.run_id as string;
  check("run_start returns a run_id", typeof runId === "string" && runId.length > 0);
  const gaps = (run.data.warnings as string[] | undefined) ?? [];
  check("an apply run warns what the profile is missing", ["No CV", "No phone", "No salary"].every((w) => gaps.some((g) => g.startsWith(w))), gaps);
  check("sync runs don't get those warnings", syncNoProfile.data.warnings === undefined);

  const writeWithoutRun = await call("job_upsert", { run_id: "nope", title: "X", company: "Y" });
  check("writes need an existing run", writeWithoutRun.isError && writeWithoutRun.text.includes("run_start"));

  const site = await call("site_get", { site: domain });
  check("unknown site has no playbook yet", site.data.known === false);

  const url = `https://${domain}/acme-test/${stamp}?utm_source=x`;
  const notFound = await call("job_find", { url });
  check("job_find on a new link finds nothing", notFound.data.found === false);

  const created = await call("job_upsert", {
    run_id: runId,
    title: "Full-stack Engineer",
    company: `Acme Test ${stamp}`,
    url,
    channel: "Ashby",
    rating: 4,
  });
  const jobId = created.data.job_id as string;
  check("job_upsert creates a job", created.data.created === true);

  const again = await call("job_upsert", {
    run_id: runId,
    title: "Full-stack Engineer",
    company: `ACME test ${stamp}`,
    url: url.split("?")[0] + "/",
  });
  check("same link is not duplicated", again.data.created === false && again.data.job_id === jobId);

  const byName = await call("job_find", { company: `acme TEST ${stamp}`, title: "full-stack engineer" });
  check("job_find matches by company + title", byName.data.found === true);

  const staged = await call("job_set_stage", { job_id: jobId, stage: "applied", run_id: runId });
  check("job_set_stage moves the job", staged.data.from === "queued" && staged.data.to === "applied");

  const bad = await call("job_set_stage", { job_id: jobId, stage: "hired" });
  check("invalid stage is rejected", bad.isError);

  // 5. Answers
  await call("answer_save", {
    question: `How many years of experience do you have with Zephyrjs${stamp}?`,
    answer: "Fictional answer for tests",
    site: domain,
    used_on_job_id: jobId,
    run_id: runId,
  });
  const found = await call("answer_find", { question: `Years of experience with Zephyrjs${stamp}`, site: domain });
  const match = (found.data.matches as { confirmed: boolean; times_used: number }[] | undefined)?.[0];
  check("answer_find finds a similar question", found.data.found === true && match?.times_used === 1);
  check("agent-saved answers start unconfirmed", match?.confirmed === false);
  const miss = await call("answer_find", { question: "Do you hold a pilot licence?" });
  check("unrelated question finds nothing", miss.data.found === false);

  // 6. Logs, learnings, blockers
  await call("run_log", {
    run_id: runId,
    level: "info",
    step: "fill_fields",
    message: "Filled the form",
    data: { email: "test@example.com", password: "hunter2", nested: { otp_code: "123456" } },
  });
  await call("site_learn", { run_id: runId, site: domain, kind: "tip", text: "Resume upload accepts PDF only" });
  const playbook = await call("site_get", { site: `https://www.${domain}/other` });
  check("site_learn feeds the playbook", (playbook.data.learnings as unknown[]).length === 1);
  const known = await call("site_list");
  const knownSite = (known.data.sites as { site: string; learnings: number }[]).find((x) => x.site === domain);
  check("site_list includes a site the agent learned", knownSite?.learnings === 1);

  const blocker = await call("blocker_add", { run_id: runId, job_id: jobId, what: "Solve the CAPTCHA" });
  const blockerId = blocker.data.blocker_id as string;
  const openBlocker = await call("blocker_add", { run_id: runId, job_id: jobId, what: "Record the video answer" });
  const openBlockerId = openBlocker.data.blocker_id as string;
  const done = await call("blocker_done", { blocker_id: blockerId });
  check("blocker_add and blocker_done work", done.data.changed === true);

  // 7. Finish and debug bundle
  const finished = await call("run_finish", { run_id: runId, result: "blocked", summary: "Stopped at CAPTCHA" });
  check("run_finish closes the run", finished.data.result === "blocked");
  const twice = await call("run_finish", { run_id: runId, result: "ok", summary: "again" });
  check("a run cannot be finished twice", twice.isError);

  const listed = await call("job_list", { stage: "applied" });
  const listedIds = (listed.data.jobs as { job_id: string }[]).map((j) => j.job_id);
  check("job_list lists the jobs in a stage", listed.data.stage === "applied" && listedIds.includes(jobId));
  const queued = await call("job_list", { stage: "queued" });
  check("job_list leaves out other stages", !(queued.data.jobs as { job_id: string }[]).some((j) => j.job_id === jobId));

  // A search or apply run can't finish ok without logging what it did.
  const empty1 = (await call("run_start", { kind: "hunt" })).data.run_id as string;
  const emptyOk = await call("run_finish", { run_id: empty1, result: "ok", summary: "nothing" });
  check("an apply, hunt or search run with no steps can't finish ok", emptyOk.isError && emptyOk.text.includes("run_log"));
  const emptyBlocked = await call("run_finish", { run_id: empty1, result: "blocked", summary: "no browser" });
  check("it can still finish blocked", !emptyBlocked.isError && emptyBlocked.data.result === "blocked");
  const logged = (await call("run_start", { kind: "search" })).data.run_id as string;
  await call("run_log", { run_id: logged, level: "info", step: "search", message: "Searched one source" });
  const loggedOk = await call("run_finish", { run_id: logged, result: "ok", summary: "searched" });
  check("with a logged step it finishes ok", !loggedOk.isError && loggedOk.data.result === "ok");
  // Remove both so the run counts checked further down stay as they were.
  for (const id of [empty1, logged]) {
    await userCol(uidA, "runs").doc(id).delete();
    for (const d of (await userCol(uidA, "run_logs").where("runId", "==", id).get()).docs) await d.ref.delete();
  }

  const bundle = await call("run_get", { run_id: runId });
  const logs = bundle.data.logs as { data: Record<string, unknown> }[];
  check("run_get returns run, logs, job and playbook",
    (bundle.data.run as { agent: string }).agent === "e2e-test" &&
      logs.length === 1 &&
      (bundle.data.job as { stage: string }).stage === "applied" &&
      (bundle.data.playbook as { known: boolean }).known === true);
  check("secrets in log data are redacted",
    logs[0].data.password === "[redacted]" &&
      (logs[0].data.nested as Record<string, unknown>).otp_code === "[redacted]" &&
      logs[0].data.email === "test@example.com");

  // 8. Another user's token sees none of it, even with A's ids.
  const other = await connect(tokenB);
  const bProfile = await other.call("profile_get");
  check("each token reads its own user's profile", bProfile.data.name === "Other Test User");
  const bFind = await other.call("job_find", { url });
  const bFindName = await other.call("job_find", { company: `Acme Test ${stamp}` });
  check("B can't find A's job by link or company", bFind.data.found === false && bFindName.data.found === false);
  const bRun = await other.call("run_get", { run_id: runId });
  check("B can't read A's run", bRun.isError && bRun.text.includes("not found"));
  const bSite = await other.call("site_get", { site: domain });
  check("B doesn't see A's playbook", bSite.data.known === false);
  const bKnown = await other.call("site_list");
  check("B's site_list leaves out A's sites", !(bKnown.data.sites as { site: string }[]).some((x) => x.site === domain));

  // CV files: private storage, handed to agents only through cv_get.
  if (process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    const noCv = await call("cv_get");
    check("cv_get without a file says not to generate one", noCv.isError && noCv.text.includes("Don't generate"));
    const pdf = new TextEncoder().encode(`%PDF-1.4\n% test cv ${stamp}\n%%EOF\n`);
    let refused = false;
    try {
      await addCvFile(uidA, { name: "Not a PDF", note: "", bytes: new TextEncoder().encode("hello") }, "user");
    } catch {
      refused = true;
    }
    check("only PDFs are accepted", refused);
    const added = await addCvFile(uidA, { name: "CV English", note: "default", bytes: pdf }, "user");
    const listedCvs = await call("cv_get");
    const cv = (listedCvs.data.cvs as { cv_id: string; download_url: string }[])[0];
    check("cv_get lists the file with a link", cv?.cv_id === added.id && typeof cv.download_url === "string");
    // The emulator applies storage.rules (deny all) to plain media URLs; production links are signed and skip them.
    const downloaded = new Uint8Array(await (await fetch(cv.download_url, { headers: { authorization: "Bearer owner" } })).arrayBuffer());
    check("the link downloads the same bytes", Buffer.from(downloaded).equals(Buffer.from(pdf)));
    const b64 = await call("cv_get", { cv_id: added.id, as: "base64" });
    check("cv_get can return the bytes as base64", Buffer.from(b64.data.base64 as string, "base64").equals(Buffer.from(pdf)));
    const prof = await call("profile_get");
    const pf = (prof.data.cvFiles as Record<string, unknown>[])[0];
    check("profile_get shows the CV without its storage path", pf?.cv_id === added.id && !("path" in pf));
    const warnRun = await call("run_start", { kind: "apply" });
    const w = (warnRun.data.warnings as string[] | undefined) ?? [];
    check("with a file, run_start stops warning about the CV", !w.some((x) => x.startsWith("No CV")) && w.some((x) => x.startsWith("No phone")));
    await userCol(uidA, "runs").doc(warnRun.data.run_id as string).delete();
    const bCv = await other.call("cv_get");
    check("B can't get A's CV", bCv.isError);
    await removeCvFile(uidA, added.id, "user");
    const gone = await call("cv_get");
    check("a removed CV is gone", gone.isError);
  } else {
    console.log("  (skipped CV checks: FIREBASE_STORAGE_EMULATOR_HOST not set)");
  }
  const bAnswer = await other.call("answer_find", { question: `Years of experience with Zephyrjs${stamp}` });
  check("B doesn't see A's answers", bAnswer.data.found === false);

  const bOwnRun = (await other.call("run_start", { kind: "apply" })).data.run_id as string;
  const attempts = await Promise.all([
    other.call("job_set_stage", { job_id: jobId, stage: "closed" }),
    other.call("job_upsert", { run_id: bOwnRun, job_id: jobId, title: "Hijacked", company: "Nope" }),
    other.call("blocker_done", { blocker_id: openBlockerId }),
    other.call("run_log", { run_id: runId, level: "info", step: "x", message: "should not land" }),
    other.call("run_finish", { run_id: runId, result: "ok", summary: "should not land" }),
    other.call("site_learn", { run_id: runId, site: domain, kind: "tip", text: "should not land" }),
    other.call("blocker_add", { run_id: bOwnRun, job_id: jobId, what: "should not land" }),
    other.call("answer_save", { question: "q", answer: "a", answer_id: (match as { answer_id?: string } | undefined)?.answer_id ?? "x" }),
    other.call("answer_save", { question: "q", answer: "a", used_on_job_id: jobId }),
    other.call("run_start", { kind: "apply", job_id: jobId }),
  ]);
  check("B's writes with A's job/run/blocker/answer ids all fail", attempts.every((r) => r.isError && r.text.includes("not found")), attempts.map((r) => r.text));

  const afterJob = (await userCol(uidA, "jobs").doc(jobId).get()).data()!;
  const afterBlocker = (await userCol(uidA, "blockers").doc(openBlockerId).get()).data()!;
  const afterLogs = await userCol(uidA, "run_logs").where("runId", "==", runId).get();
  const afterLearnings = await userCol(uidA, "site_learnings").where("siteId", "==", domain).get();
  check("A's data is unchanged",
    afterJob.stage === "applied" && afterJob.title === "Full-stack Engineer" &&
      afterBlocker.status === "open" && afterLogs.size === 1 && afterLearnings.size === 1);
  const bJobs = await userCol(uidB, "jobs").get();
  check("nothing of A's landed in B's workspace", bJobs.empty);
  await other.client.close();

  // 9. A read-only token of A: reads work, writes don't.
  const ro = await connect(tokenRo);
  const roNames = (await ro.client.listTools()).tools.map((t) => t.name).sort();
  check("read-only token lists only the read tools", JSON.stringify(roNames) === JSON.stringify([...READ_ONLY_TOOLS].sort()), roNames);
  const roRead = await ro.call("run_get", { run_id: runId });
  const roFind = await ro.call("job_find", { url });
  check("read-only token reads its user's data", !roRead.isError && roFind.data.found === true);
  const roWrites = await Promise.all([
    ro.call("run_start", { kind: "apply" }),
    ro.call("job_set_stage", { job_id: jobId, stage: "closed" }),
    ro.call("blocker_done", { blocker_id: openBlockerId }),
    ro.call("answer_save", { question: "q", answer: "a" }),
    ro.call("site_learn", { run_id: runId, site: domain, kind: "tip", text: "no" }),
  ]);
  check("read-only token can't call write tools", roWrites.every((r) => r.isError), roWrites.map((r) => r.text));
  const roAfter = (await userCol(uidA, "jobs").doc(jobId).get()).get("stage");
  const roRuns = await userCol(uidA, "runs").get();
  check("read-only calls wrote nothing", roAfter === "applied" && roRuns.size === 1);
  await ro.client.close();

  // 10. A revoked token stops working. Revoking goes through revokeAgent, as on
  // the Agents page, and one user can't revoke another user's token.
  check("a user can't revoke another user's token", (await revokeAgent(uidA, sha256(tokenB))) === false);
  check("revokeAgent revokes the owner's token", (await revokeAgent(uidB, sha256(tokenB))) === true);
  const revoked = await fetch(MCP_URL, { method: "POST", headers: { authorization: `Bearer ${tokenB}` }, body: "{}" });
  check("revoked tokens are rejected", revoked.status === 401);

  await client.close();
  console.log(`\n${passed} checks passed.`);
}

async function connect(token: string) {
  const client = new Client({ name: "applytide-e2e", version: "0.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_URL), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    let res: Result;
    try {
      res = (await client.callTool({ name, arguments: args })) as Result;
    } catch (error) {
      // An unknown tool can come back as a protocol error instead of a tool error.
      return { isError: true, text: String(error), data: {} as Record<string, unknown> };
    }
    const text = res.content[0]?.text ?? "";
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(text);
    } catch {
      data = { text };
    }
    return { isError: res.isError === true, text, data };
  };
  return { client, call };
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(`\nFAILED: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  },
);
