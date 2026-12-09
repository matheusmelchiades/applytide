/**
 * End-to-end check of /api/mcp with a real MCP client, using fictional data.
 * Runs only against the Firestore emulator because it writes test records.
 *
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run start   # in one terminal
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 MCP_URL=http://localhost:3000/api/mcp npm run test:mcp
 */
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { getDb } from "../lib/firestore";
import { createAgent } from "../lib/mcp/auth";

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

  const { token } = await createAgent("e2e-test");
  const client = new Client({ name: "applytide-e2e", version: "0.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_URL), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );

  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const res = (await client.callTool({ name, arguments: args })) as Result;
    const text = res.content[0]?.text ?? "";
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(text);
    } catch {
      data = { text };
    }
    return { isError: res.isError === true, text, data };
  };

  // 2. Discovery
  const instructions = client.getInstructions() ?? "";
  check("sends workflow instructions", instructions.includes("run_start"));
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  check("exposes 14 tools", names.length === 14, names);

  // 3. Profile
  await getDb().collection("profile").doc("main").delete();
  const empty = await call("profile_get");
  check("empty profile tells the agent to ask", empty.isError && empty.text.includes("Ask Matt"));
  await getDb().collection("profile").doc("main").set({ name: "Test User", location: "Testville" });
  const profile = await call("profile_get");
  check("profile_get returns the profile", profile.data.name === "Test User");

  // 4. A full apply run. A unique fake domain keeps repeated runs independent.
  const stamp = Date.now();
  const domain = `ats-${stamp}.example.com`;
  const run = await call("run_start", { kind: "apply", site: `https://${domain}/acme-test/123` });
  const runId = run.data.run_id as string;
  check("run_start returns a run_id", typeof runId === "string" && runId.length > 0);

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

  const blocker = await call("blocker_add", { run_id: runId, job_id: jobId, what: "Solve the CAPTCHA" });
  const blockerId = blocker.data.blocker_id as string;
  const done = await call("blocker_done", { blocker_id: blockerId });
  check("blocker_add and blocker_done work", done.data.changed === true);

  // 7. Finish and debug bundle
  const finished = await call("run_finish", { run_id: runId, result: "blocked", summary: "Stopped at CAPTCHA" });
  check("run_finish closes the run", finished.data.result === "blocked");
  const twice = await call("run_finish", { run_id: runId, result: "ok", summary: "again" });
  check("a run cannot be finished twice", twice.isError);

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

  await client.close();
  console.log(`\n${passed} checks passed.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(`\nFAILED: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  },
);
