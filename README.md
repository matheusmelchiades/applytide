# ApplyTide

**The operations layer for an AI job-search agent.** The agent searches, applies and follows up through an MCP server; a control app shows everything it did and hands off to you only when a human is needed.

> Work in progress. The MCP server and the control app are running. Real usage metrics will be published here once the system has been measuring for long enough. Until then, there are no numbers in this README that the system didn't produce.

- [Why I built it](#why-i-built-it)
- [Mapping the process before automating it](#mapping-the-process-before-automating-it)
- [Before and after](#before-and-after)
- [How it works](#how-it-works)
- [What this project is (and isn't)](#what-this-project-is-and-isnt)
- [Status and roadmap](#status-and-roadmap)
- [Setup and internals](docs/setup.md)

---

## Why I built it

In October 2026 my contract ended after four years building a multi-provider, multi-country messaging service (email, Slack, WhatsApp, SMS). I started looking for a remote full-stack role and leaned on Claude to help me apply.

In about ten weeks I sent around **115 applications across more than 10 platforms**. Only one of them reached an interview. The problem wasn't effort. It was that the process had no system behind it:

- **No view of the whole.** I couldn't tell which stage each application was in, or which ones had gone cold.
- **Every site is different,** and what I learned about one (this ATS blocks submission, that one requires a GitHub link, another asks for an English test) was lost between sessions.
- **Inconsistent answers.** Different platforms got slightly different versions of me: a wrong city here, an inflated "years of X" there, an old CV somewhere else.
- **Failures left no trace.** When something broke, the reason lived only in a chat log.
- **What only I could do got buried.** A video interview with a deadline sat in the same pile as everything else.

I'm also aiming for **Forward Deployed Engineer** and AI engineering roles, where the job is to make an AI agent work inside someone's real, messy process. So instead of a bot that fires off more applications, I treated my own job search as the client and built what an FDE would build: clear tools for the agent, knowledge that improves with every run, logs that close the debugging loop, and a hard line between what the agent does and what a person decides.

## Mapping the process before automating it

Before writing code I described the process with four questions: what goes in, what comes out, who does it today and what hurts. The process is **"apply to a remote job"**.

```mermaid
mindmap
  root((Apply to a<br/>remote job))
    INPUT
      Job link from any board or ATS
      Profile: right CV, contact, years per tech, standard answers
      Rules: what I never claim, no invented numbers
      Access to each platform
    OUTPUT
      Application sent and tracked, never duplicated
      Or a clear blocker for the human: what, link, deadline
      Follow-up: replies move the job to the next stage
    WHO DOES
      Before: me, with Claude in scattered chats
      Now: the agent through the MCP server
      Always the human: passwords, CAPTCHAs, terms, videos, personal questions, accepting an offer
    PAIN
      Volume across 10+ platforms
      No view of the whole pipeline
      Site knowledge lost between sessions
      Inconsistent answers
      Errors with no trace
      Human tasks buried
```

Then I broke it into sub-processes, each with the same four questions:

| Sub-process | Input | Output | Who does it | Pain |
| --- | --- | --- | --- | --- |
| **Search** | Platforms, filters (remote, hires from Brazil, JS/TS stack) | Jobs worth applying to, with fit and weak points | Agent; human approves the criteria | Same job on several sites; hidden filters |
| **Apply** | Job + profile + the site's playbook | Application sent, or a blocker for the human | Agent; human solves CAPTCHA, password, video | Every site differs; inconsistent answers; no trace of errors |
| **Follow up** | Inbox replies, 21-day cold window | Stage updated, stale jobs flagged, follow-ups | Daily sync (planned); human replies and interviews | No view of the whole; deadlines lost in the noise |

## Before and after

```mermaid
flowchart LR
  subgraph Before["Before: scattered chats"]
    direction TB
    B1[Find a job] --> B2[Ask Claude in a new chat]
    B2 --> B3[Fill the form by hand or with help]
    B3 --> B4{Worked?}
    B4 -- yes --> B5[Maybe note it in a doc]
    B4 -- no --> B6[Reason stays in the chat]
    B5 --> B7[(3 docs + chat history)]
    B6 --> B7
  end

  subgraph After["After: ApplyTide"]
    direction TB
    A1[Job link] --> A2[Agent checks: already tracked?]
    A2 --> A3[Loads profile + site playbook]
    A3 --> A4[Applies, logging every step]
    A4 --> A5{Result}
    A5 -- ok --> A6[Stage: applied]
    A5 -- needs a human --> A7[Blocker in 'Needs you']
    A5 -- error --> A8[Run log, debuggable later]
    A6 & A7 & A8 --> A9[(One source of truth)]
  end

  Before ~~~ After
```

## How it works

### Architecture

Everything lives in one Next.js app: the MCP server the agent talks to, and the control app the human uses. Both read and write the same per-user data in Firestore.

```mermaid
flowchart LR
  subgraph Agents["Any MCP client"]
    CC[Claude Code + skills]
    CW[Claude on the web]
    OA[Other agents]
  end

  subgraph App["ApplyTide (Next.js on Vercel)"]
    MCP["/api/mcp<br/>stateless MCP server<br/>14 tools + workflow rules"]
    UI["Control app<br/>Needs you · Jobs · Runs · Sources · Profile · Agents"]
    DATA["lib/data/*<br/>every call takes the uid"]
  end

  DB[("Firestore<br/>users/{uid}/…")]
  H((You))

  CC & CW & OA -- "Bearer token (one per agent)" --> MCP
  H -- "Google sign-in" --> UI
  MCP --> DATA
  UI --> DATA
  DATA --> DB
```

- **One token per agent**, stored only as a SHA-256 hash. The user id comes from the token, never from tool input, so one user's agent can't touch another user's data. Read-only tokens can only look.
- **Rules travel with the server.** On connect, every agent gets the same workflow instructions. Personal rules (what to never claim, location) live in each user's profile in Firestore, never in this repo.

### The agent's tools

```mermaid
mindmap
  root((MCP tools))
    Profile
      profile_get
      answer_find
      answer_save
    Sites
      site_get
      site_learn
    Jobs
      job_find
      job_upsert
      job_set_stage
    Needs you
      blocker_add
      blocker_done
    Runs
      run_start
      run_log
      run_finish
      run_get
```

| Group | Tool | What it does |
| --- | --- | --- |
| Profile | `profile_get` | Contact, location, CVs, years per technology, standard answers, "never claim" list |
| | `answer_find` | Closest saved answer to a form question, and whether it is confirmed |
| | `answer_save` | Save an answer or record where it was used (agent answers start unconfirmed) |
| Sites | `site_get` | Playbook for a site or ATS: access, status, fields, known blocks, learnings |
| | `site_learn` | Record a field, block or tip learned during a run |
| Jobs | `job_find` | Is this job already tracked? By link or company + title |
| | `job_upsert` | Create or update a job without duplicating it |
| | `job_set_stage` | Move a job between stages and log the event |
| Needs you | `blocker_add` | Something only the human can do (password, CAPTCHA, video, personal question) |
| | `blocker_done` | Close it |
| Runs | `run_start`, `run_log`, `run_finish` | Open, log and close every routine (apply, search, sync, signup) |
| | `run_get` | Debug bundle: run, steps, job and playbook |

### One application, end to end

```mermaid
sequenceDiagram
  autonumber
  actor H as You
  participant A as Agent
  participant M as ApplyTide MCP
  participant S as Job site / ATS

  H->>A: "Apply to this job" + link
  A->>M: run_start(kind: apply)
  A->>M: job_find(link)
  alt already tracked
    M-->>A: existing job
    A->>M: run_finish(ok) — no duplicate
  else new job
    A->>M: profile_get · site_get(site)
    M-->>A: profile, rules, playbook
    A->>M: job_upsert(queued)
    A->>S: open form, fill fields
    loop each form question
      A->>M: answer_find(question)
      M-->>A: saved answer (confirmed or not)
      A->>M: run_log(step)
    end
    alt CAPTCHA, password, video or personal question
      A->>M: blocker_add(what, link, deadline)
      A->>M: run_finish(blocked)
      M-->>H: shows up in "Needs you"
    else submitted
      A->>S: submit
      A->>M: job_set_stage(applied)
      A->>M: site_learn(new field / tip)
      A->>M: run_finish(ok)
    end
  end
```

### Where the human stays in the loop

The agent never types passwords, solves CAPTCHAs, accepts terms of use, records videos, answers personal questions or accepts an offer. It records a blocker and moves on to the next job.

```mermaid
flowchart TD
  Q{What does this step need?}
  Q -- "Form field with a saved,<br/>confirmed answer" --> AG[Agent fills it]
  Q -- "New question" --> NEW[Agent drafts an answer<br/>saved as unconfirmed]
  NEW --> REV[You confirm or fix it<br/>in Profile]
  REV --> AG
  Q -- "Password · CAPTCHA · terms<br/>video · personal question" --> BL[blocker_add]
  BL --> NY["'Needs you' list<br/>what · link · deadline"]
  NY --> YOU((You do it))
  YOU --> DONE[blocker_done]
  Q -- "Claim on the 'never claim' list" --> STOP[Agent does not claim it]
```

### Job stages

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> applied: submitted
  applied --> screening: recruiter replied
  screening --> interview
  interview --> offer
  applied --> stale: no reply in 21 days
  screening --> stale
  stale --> screening: late reply
  queued --> closed
  applied --> closed: rejected
  screening --> closed
  interview --> closed
  offer --> closed: accepted or declined
  closed --> [*]
```

### Knowledge that improves with every run

Every site behaves differently. Instead of losing that knowledge between chats, the agent records it, and a human confirms it before it becomes part of the playbook.

```mermaid
flowchart LR
  R[Run on a site] --> L[site_learn<br/>field · block · tip]
  L --> P[Unconfirmed learning]
  P --> C{You review it<br/>in Sources}
  C -- confirm --> PB[(Site playbook)]
  C -- discard --> X[Dropped]
  PB --> N[Next run: site_get<br/>starts with what's known]
  N --> R
```

### Closing the debugging loop

When a run fails, the reason doesn't stay in a chat. Any agent can pull the full context and explain or fix it.

```mermaid
flowchart LR
  F[Run fails or is blocked] --> RL[Every step already in run_log<br/>secrets redacted]
  RL --> UI[Runs page shows the timeline]
  UI --> ASK["Ask Claude: 'why did run X fail?'"]
  ASK --> RG[run_get<br/>run + steps + job + playbook]
  RG --> FIX[Diagnosis and fix:<br/>retry, new playbook tip, or blocker]
  FIX --> PB[(Better playbook)]
```

## What this project is (and isn't)

It is **not** a bot that blasts applications. Volume was never the problem; the lack of a system was.

It **is** the operations layer around an agent working in a real, inconsistent process:

| What an FDE-style deployment needs | How ApplyTide does it |
| --- | --- |
| Clear, well-scoped tools for the agent | 14 MCP tools with typed inputs; idempotent job upserts so nothing is duplicated |
| Knowledge that compounds | Per-site playbooks plus learnings confirmed by a human |
| Observability | A log per step, per run; `run_get` hands the whole context back to the agent |
| A clear human/agent boundary | Blockers for anything that needs a person, surfaced in one list |
| Honesty enforced by the system | A "never claim" list, and every answer keeps its origin and confirmation status |
| Multi-user from day one | Per-user data, per-agent tokens, read-only access, no user id ever taken from input |

It's a personal project, not a client one. It applies the same thinking I used integrating many providers and channels into one messaging service, this time to an AI agent.

## Status and roadmap

```mermaid
flowchart LR
  D1["✅ Infra<br/>Vercel + Firestore<br/>smoke tests"] --> D2["✅ MCP server<br/>14 tools, e2e tests"]
  D2 --> D3["✅ Multi-user<br/>Google sign-in,<br/>per-agent tokens"]
  D3 --> D4["✅ Control app<br/>Needs you · Jobs · Runs<br/>Sources · Profile · Agents"]
  D4 --> N1["⏳ Import existing<br/>applications and playbooks"]
  N1 --> N2["⏳ Daily inbox sync<br/>replies move stages"]
  N2 --> N3["⏳ OAuth to connect<br/>as a claude.ai connector"]
  N3 --> N4["⏳ Publish real metrics"]
```

What I'll measure once it has been running long enough (no numbers until then):

- share of runs that finish without human intervention;
- most common errors, and how many the site playbooks resolved;
- time from submission to the job showing up correctly in the tracker.

## Stack

Next.js (App Router) on Vercel, Firestore through `firebase-admin`, Firebase Auth for Google sign-in, and the [Model Context Protocol](https://modelcontextprotocol.io) TypeScript SDK over Streamable HTTP.

## Run it yourself

Setup, local emulators, tests, deploy and the data layout are in **[docs/setup.md](docs/setup.md)**.

Quick connect from Claude Code once it's deployed:

```bash
claude mcp add --transport http applytide https://<your-app>.vercel.app/api/mcp \
  --header "Authorization: Bearer <agent token>"
```

## License

MIT
