/**
 * Fill the Firestore emulator with two obviously fictional users, each with
 * their own workspace under users/{uid}, for local UI work and isolation checks.
 * Refuses to run against anything but the emulator. Wipes those users first.
 * With FIREBASE_AUTH_EMULATOR_HOST set, also adds them to the Auth emulator
 * (Google provider), so you can pick them in the emulator's sign-in popup.
 *
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run seed:emulator
 */
import { createHash } from "node:crypto";
import { Timestamp, type WriteBatch } from "firebase-admin/firestore";
import { agentsCol, userCol, userRef, type UserCollection } from "../lib/data/db";
import { getAdminAuth, getDb } from "../lib/firestore";
import { USER_ACTOR } from "../lib/domain";
import { keywords, normalizeText, urlKey } from "../lib/mcp/util";

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error("Refusing to seed: FIRESTORE_EMULATOR_HOST is not set. This script only writes to the emulator.");
  process.exit(1);
}

// Fictional people; example.com never receives mail.
const USERS = [
  { uid: "demo-alex-0001", name: "Alex Example", email: "alex.example@example.com", jobs: 24 },
  { uid: "demo-sam-0002", name: "Sam Sample", email: "sam.sample@example.com", jobs: 6 },
];
const NOW = Date.now();
const DAY = 86_400_000;
const at = (daysAgo: number, minutes = 0) => Timestamp.fromMillis(NOW - daysAgo * DAY + minutes * 60_000);
const dateIn = (days: number) => new Date(NOW + days * DAY).toISOString().slice(0, 10);

// Fictional ATS domains (.test is reserved and never resolves).
const SITES = ["jobs.ashby-demo.test", "boards.greenhouse-demo.test", "careers.lever-demo.test", "jobs.workable-demo.test", "talent.example-board.test"];
const COMPANIES = ["Northwind Demo", "Contoso Labs", "Fabrikam Test", "Tailspin Toys", "Wingtip Demo", "Litware Sample", "Adatum Test", "Proseware Demo", "Fourth Coffee Labs", "Woodgrove Sample", "Alpine Ski Demo", "Coho Test Winery", "Lucerne Publishing Demo", "Margie Travel Test"];
const ROLES = ["Full-stack Engineer", "Senior Backend Engineer", "Frontend Engineer (React)", "Platform Engineer", "Software Engineer, Payments", "Node.js Developer", "Staff Engineer", "Product Engineer"];
const CHANNELS = ["Ashby", "Greenhouse", "Lever", "Workable", "Example Board"];
const STAGE_PLAN = ["queued", "queued", "queued", "applied", "applied", "applied", "applied", "applied", "applied", "screening", "screening", "interview", "offer", "stale", "stale", "closed", "closed", "applied", "queued", "applied", "screening", "stale", "applied", "closed"] as const;

async function wipe() {
  const db = getDb();
  for (const u of USERS) {
    await db.recursiveDelete(userRef(u.uid));
    const agents = await agentsCol().where("uid", "==", u.uid).get();
    await Promise.all(agents.docs.map((d) => d.ref.delete()));
  }
}

async function addAuthUsers() {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) return;
  const auth = getAdminAuth();
  await auth.deleteUsers(USERS.map((u) => u.uid)).catch(() => {});
  const res = await auth.importUsers(
    USERS.map((u) => ({
      uid: u.uid,
      email: u.email,
      emailVerified: true,
      displayName: u.name,
      providerData: [{ uid: `google-${u.uid}`, email: u.email, displayName: u.name, providerId: "google.com" }],
    })),
  );
  if (res.failureCount) console.warn("Some Auth emulator users were not added", res.errors);
}

async function seedUser(u: (typeof USERS)[number]) {
  const db = getDb();
  const col = (name: UserCollection) => userCol(u.uid, name);
  const batches: WriteBatch[] = [db.batch()];
  let ops = 0;
  const put = (ref: FirebaseFirestore.DocumentReference, data: Record<string, unknown>) => {
    if (ops >= 450) {
      batches.push(db.batch());
      ops = 0;
    }
    batches[batches.length - 1].set(ref, data);
    ops++;
  };

  // Agents: tokens are random and thrown away; only hashes are stored, like the real ones.
  const agents = [
    { name: "claude-code", access: "rw", daysAgo: 40, used: 0.1 },
    { name: "scheduled-sync", access: "ro", daysAgo: 20, used: 1 },
    { name: "old-laptop", access: "rw", daysAgo: 90, used: 60, disabled: true },
  ];
  const agentIds: Record<string, string> = {};
  for (const a of agents) {
    const id = createHash("sha256").update(`seed-${u.uid}-${a.name}-${Math.random()}`).digest("hex");
    agentIds[a.name] = id;
    put(agentsCol().doc(id), {
      uid: u.uid,
      name: a.name,
      access: a.access,
      disabled: a.disabled === true,
      createdAt: at(a.daysAgo),
      lastUsedAt: at(a.used),
    });
  }

  put(userRef(u.uid), { email: u.email, name: u.name, createdAt: at(60), lastSeenAt: at(0.1) });

  put(col("profile").doc("main"), {
    name: u.name,
    headline: "Fictional software engineer for local testing",
    email: u.email,
    phone: "+00 0000-0000",
    location: "Testville, Nowhere",
    timezone: "UTC",
    workAuthorization: "Remote only (fictional)",
    rates: [
      { label: "Default (contractor)", value: "USD 0,000/month (fictional)", note: "made up" },
      { label: "Hourly", value: "USD 00/h (fictional)", note: "" },
    ],
    noticePeriod: "2 weeks",
    links: { linkedin: "https://www.example.com/in/test-user", github: "https://github.example.com/test-user", portfolio: "https://test-user.example.com" },
    cvs: [
      { name: "CV English", url: "https://files.example.com/cv-en.pdf", note: "One column, for ATS forms (fictional)." },
      { name: "CV Português", url: "https://files.example.com/cv-pt.pdf", note: "For Portuguese-language postings (fictional)." },
    ],
    years: { TypeScript: 6, React: 5, "Node.js": 6, PostgreSQL: 4, AWS: 2 },
    languages: ["English (fictional C1)", "Portuguese (native, fictional)"],
    neverClaim: ["Kubernetes in production", "Team lead title", "A university degree"],
    updatedAt: at(3),
  });

  // Sites and learnings
  const siteStatus = ["ok", "needs_you", "ok", "blocked", "unknown"];
  SITES.forEach((domain, i) => {
    put(col("sites").doc(domain), {
      domain,
      kind: i === 4 ? "board" : "ats",
      status: siteStatus[i],
      access: i === 1 ? "Google sign-in (fictional)" : i === 3 ? "Email + password, then a verification code" : "No account needed",
      fields: ["Name", "Email", "CV upload", ...(i % 2 ? ["Cover letter", "Salary expectation"] : ["LinkedIn URL"])],
      knownBlocks: i === 3 ? ["CAPTCHA after the second application in a day"] : i === 1 ? ["Passkey prompt on new devices"] : [],
      lastCheckedAt: at(i + 1),
      updatedAt: at(i + 1),
    });
    const learnings = [
      { kind: "field", text: "The phone field needs the country code with a plus sign.", confirmed: true, failures: 0 },
      { kind: "tip", text: "The CV upload accepts PDF only, up to 5 MB.", confirmed: i % 2 === 0, failures: 0 },
      { kind: "block", text: "A CAPTCHA appears after submitting; stop and add a blocker.", confirmed: false, failures: i === 3 ? 2 : 0 },
    ].slice(0, 1 + (i % 3) + (i === 3 ? 1 : 0));
    learnings.forEach((l, j) =>
      put(col("site_learnings").doc(), {
        siteId: domain,
        ...l,
        evidenceRunId: null,
        createdBy: "claude-code",
        createdAt: at(10 - j - i),
      }),
    );
  });

  // Jobs, events, runs, logs, blockers
  const jobIds: string[] = [];
  for (let i = 0; i < u.jobs; i++) {
    const stage = STAGE_PLAN[i];
    const company = COMPANIES[i % COMPANIES.length];
    const title = ROLES[i % ROLES.length];
    const site = SITES[i % SITES.length];
    const url = `https://${site}/${normalizeText(company).replace(/ /g, "-")}/${1000 + i}`;
    const created = 2 + ((i * 7) % 45);
    const jobRef = col("jobs").doc();
    jobIds.push(jobRef.id);
    const applied = stage !== "queued";
    const runRef = col("runs").doc();
    const result = i % 7 === 3 ? "blocked" : i % 11 === 5 ? "error" : "ok";

    put(jobRef, {
      title,
      company,
      titleKey: normalizeText(title),
      companyKey: normalizeText(company),
      url,
      urlKey: urlKey(url),
      channel: CHANNELS[i % CHANNELS.length],
      region: ["Worldwide", "LATAM", "Europe", "US"][i % 4],
      salary: i % 3 === 0 ? "USD 4,000–5,000 / month (fictional)" : null,
      rating: 1 + (i % 5),
      weakPoints: i % 4 === 0 ? ["Asks for Go experience", "Prefers 8+ years"] : [],
      notes: i % 5 === 0 ? "Fictional note: small team, async culture." : null,
      stage,
      createdAt: at(created),
      updatedAt: at(Math.max(0, created - 2)),
      ...(applied ? { appliedAt: at(created - 1) } : {}),
      createdBy: "claude-code",
      lastRunId: runRef.id,
    });

    put(runRef, {
      kind: "apply",
      site,
      jobId: jobRef.id,
      skillVersion: "apply@0.3",
      agent: "claude-code",
      agentId: agentIds["claude-code"],
      startedAt: at(created - 1),
      finishedAt: at(created - 1, 6),
      result,
      summary:
        result === "ok"
          ? "Filled the form and submitted it."
          : result === "blocked"
            ? "Stopped at a CAPTCHA after filling the form."
            : "The upload step timed out twice.",
    });
    const steps: [string, string, string, Record<string, unknown> | null][] = [
      ["info", "open_form", "Opened the application form", { url }],
      ["info", "fill_fields", "Filled 8 fields from the profile", { name: u.name, email: u.email, password: "[redacted]" }],
      ["info", "upload_cv", "Uploaded CV English", { file: "cv-en.pdf" }],
      result === "ok"
        ? ["info", "submit", "Submitted; confirmation page shown", null]
        : result === "blocked"
          ? ["block", "submit", "CAPTCHA shown after submit", null]
          : ["error", "upload_cv", "Upload timed out after 2 tries", { tries: 2 }],
    ];
    steps.forEach(([level, step, message, data], j) =>
      put(col("run_logs").doc(), {
        runId: runRef.id,
        at: at(created - 1, j + 1),
        level,
        step,
        message,
        data,
        screenshotUrl: level !== "info" ? "https://files.example.com/screenshots/fictional.png" : null,
        agent: "claude-code",
      }),
    );

    put(col("events").doc(), { jobId: jobRef.id, type: "created", actor: "claude-code", note: null, runId: runRef.id, at: at(created) });
    if (applied) {
      put(col("events").doc(), { jobId: jobRef.id, type: "sent", from: "queued", to: "applied", actor: "claude-code", note: null, runId: runRef.id, at: at(created - 1, 7) });
    }
    if (!["queued", "applied"].includes(stage)) {
      put(col("events").doc(), { jobId: jobRef.id, type: "stage", from: "applied", to: stage, actor: i % 2 ? USER_ACTOR : "scheduled-sync", note: stage === "closed" ? "Fictional rejection email." : null, runId: null, at: at(Math.max(0, created - 3)) });
    }

    if (stage === "queued" || result === "blocked" || stage === "interview") {
      put(col("blockers").doc(), {
        what:
          stage === "interview"
            ? `Record the video answer for ${company}`
            : result === "blocked"
              ? `Solve the CAPTCHA on ${site}`
              : `Answer 2 personal questions for ${company}`,
        jobId: jobRef.id,
        link: url,
        dueDate: stage === "interview" ? dateIn(4) : i % 3 === 0 ? dateIn(10 - i) : null,
        status: "open",
        runId: runRef.id,
        createdBy: "claude-code",
        createdAt: at(created - 1, 8),
        doneAt: null,
      });
    }
  }
  // A blocker without a job, and one already done.
  put(col("blockers").doc(), { what: "Confirm the passkey on talent.example-board.test", jobId: null, link: "https://talent.example-board.test/login", dueDate: null, status: "open", runId: null, createdBy: "scheduled-sync", createdAt: at(2), doneAt: null });
  put(col("blockers").doc(), { what: "Type the verification code sent by email", jobId: jobIds[3], link: null, dueDate: null, status: "done", runId: null, createdBy: "claude-code", createdAt: at(12), doneAt: at(11), doneBy: USER_ACTOR });

  // A search run with no job.
  const searchRun = col("runs").doc();
  put(searchRun, { kind: "search", site: SITES[4], jobId: null, skillVersion: "search@0.2", agent: "scheduled-sync", agentId: agentIds["scheduled-sync"], startedAt: at(0.2), finishedAt: at(0.2, 3), result: "ok", summary: "Found 3 new postings, 1 already tracked." });
  put(col("run_logs").doc(), { runId: searchRun.id, at: at(0.2, 1), level: "info", step: "search", message: "Searched for remote TypeScript roles", data: { query: "typescript remote" }, screenshotUrl: null, agent: "scheduled-sync" });

  // Answers
  const answers = [
    { q: "How many years of experience do you have with TypeScript?", a: "6 years (fictional).", confirmed: true },
    { q: "What is your notice period?", a: "2 weeks (fictional).", confirmed: true },
    { q: "Are you authorized to work remotely for a US company?", a: "Yes, as a contractor (fictional).", confirmed: false },
    { q: "Tell us about a project you are proud of.", a: "A fictional payments dashboard used by a fictional team.", confirmed: false },
    { q: "What are your salary expectations?", a: "Fictional range, open to discuss.", confirmed: true },
    { q: "Why do you want to work here?", a: "Fictional answer about the product and the team.", confirmed: false },
  ];
  answers.forEach((x, i) => {
    const used = jobIds.filter((_, j) => (j + i) % 4 === 0).slice(0, 3);
    put(col("answers").doc(), {
      question: x.q,
      answer: x.a,
      keywords: keywords(x.q),
      site: i === 3 ? SITES[0] : null,
      confirmed: x.confirmed,
      usedCount: used.length,
      usedInJobs: used,
      createdBy: i % 2 ? "claude-code" : USER_ACTOR,
      runId: null,
      createdAt: at(30 - i),
      updatedAt: at(10 - i),
    });
  });

  for (const b of batches) await b.commit();
  console.log(`Seeded ${u.name} (${u.uid}): ${u.jobs} jobs, ${SITES.length} sites, ${answers.length} answers, ${agents.length} agents.`);
}

async function main() {
  await wipe();
  for (const u of USERS) await seedUser(u);
  await addAuthUsers();
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
