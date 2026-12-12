<p align="center">
  <img src="docs/assets/hero.svg" alt="ApplyTide: a job link goes to the AI assistant, which fills in and sends the application, keeps every application in one tracker, and asks you when it needs you." width="100%">
</p>

<p align="center">
  <a href="https://applytide.vercel.app"><img alt="Try it free" src="https://img.shields.io/badge/Try_it-applytide.vercel.app-F4A259?style=for-the-badge"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-14212B?style=for-the-badge"></a>
  <img alt="Open source" src="https://img.shields.io/badge/open_source-yes-2F6B4F?style=for-the-badge">
  <img alt="Works with Claude through MCP" src="https://img.shields.io/badge/works_with-Claude_(MCP)-5A6670?style=for-the-badge">
</p>

**An open-source AI assistant that helps you apply to jobs, keeps track of every application, and tells you when it needs you. Everything it sends is true and comes from your own information.**

> Work in progress. It's running, and results will be shared here once there is real data. No numbers in this page are made up.

---

## In 30 seconds

- **Where it started:** in a few weeks of job hunting I applied on more than 10 different websites. I lost track of where each one stood, kept typing the same information into every new platform, and missed things that only I could do.
- **What it is:** an AI assistant that does the repetitive part of applying, writes down everything it does in one place, and stops to ask you whenever a decision or a personal answer is needed.
- **Who it's for:** anyone looking for a job. It's free and open source, and each person gets their own private space.
- **What it is not:** a tool to send hundreds of applications or to cut corners. It only uses information you gave and approved, and it never makes anything up.
- **Why I built it this way:** it's the same job a *Forward Deployed Engineer* does for a company: take a real process, understand where it hurts, and put AI to work in it safely, with people in control.

**[Try it yourself →](https://applytide.vercel.app)** Sign in with Google and you get your own empty, private workspace.

## See it in action

One application going through ApplyTide, from the job link to "Applied". It's a real run against the app, with fictional data.

<p align="center">
  <img src="docs/assets/demo.gif" alt="Demo: the assistant checks the job isn't tracked yet, adds it, fills in the form with approved answers, stops at a CAPTCHA and hands it to the user, then sends the application and moves it to Applied." width="100%">
</p>

## My story

Late in 2026 I started looking for a new remote role as a full-stack developer. Like most people, I applied a lot, on many different job sites.

The volume wasn't the hard part. The hard part was that every platform worked differently, I had to sign up and type my whole profile again on each one, and I had no single place to see what was happening. Applications went quiet and I didn't notice.

I could have looked for a way to send more applications, faster. I didn't want that: it's not fair to the people reading them, and it's not who I want to be as an engineer. So I did what I'd do for a client. I mapped the process, found where it hurt, and built a system that keeps the search organized and honest, with AI doing the repetitive work.

It started with my problem, but I'm not the only one living it. So from the first line of code I built it to be shared: open source, with accounts, so anyone can use it with their own information.

I'm also aiming for *Forward Deployed Engineer* and AI engineering roles. This project is my way of showing, with a real problem I'm living right now, that I can take a messy process and put AI to work in it responsibly.

## Built to share

- **Free and open source** (MIT license). Anyone can use it, study it or run their own copy.
- **Your own private space.** Sign in with Google and you get an empty workspace. Nobody else sees your profile, jobs or answers.
- **Works with the AI you already use.** It connects to any assistant that speaks the open MCP standard, such as Claude.
- **Your data stays out of the code.** Personal information lives in your account, never in this repository.

## Honest by design

ApplyTide is a tracking and assistance system, not a shortcut.

- **Only your real information.** Every answer comes from your profile and the answers you approved. If a question has no approved answer, the assistant drafts one, marks it as unconfirmed, and waits for you.
- **Nothing made up.** No invented experience, numbers or skills. You keep a list of things you never claim, and the assistant follows it.
- **No getting around the rules.** Security checks, passwords and terms of use are always done by you. The assistant doesn't bypass them.
- **Every action is recorded.** You can see exactly what was sent on your behalf, where, and when.

## The problem

Looking for a job is a process, but most of us run it without a system. This is what it looked like for me:

| What happened | Why it hurt |
| --- | --- |
| Applications spread across 10+ websites | I couldn't see where each one stood, or which ones needed a follow-up |
| Every new platform meant learning how it works and typing my whole profile again | The same work over and over, even for things I had already filled in elsewhere |
| I answered the same questions on every site | Small differences crept in (a wrong city, an old CV) |
| When something failed, nobody wrote down why | The same error could happen again |
| Some steps only I can do (a video, a password) | They got lost among everything else |

## The idea

Instead of applying *faster*, apply *better*: one place that knows every application, an assistant that does the repetitive work, and a clear line for what stays with you.

```mermaid
flowchart LR
  J[A job you want] --> A[AI assistant<br/>fills in and sends<br/>the application]
  A --> T[(One tracker<br/>with every application)]
  A -- "needs a decision<br/>or a personal answer" --> Y((You))
  Y --> T
  T --> V[You always know<br/>where each one stands]
```

## What it does, and what stays with you

| The assistant does | You always do |
| --- | --- |
| Checks if you already applied | Passwords and security checks |
| Fills in the form with your approved answers | Accept terms of use |
| Sends the application | Record videos |
| Writes down every step | Answer personal questions |
| Remembers how each website works | Approve any new answer before it's reused |
| | Decide on interviews and offers |

When the assistant hits something on your side, it doesn't guess. It puts it in a **"Needs you"** list with what's needed, the link and the deadline, and moves on to the next job.

## What it looks like

All screenshots use fictional data.

| | |
| --- | --- |
| <img src="docs/assets/screens/inbox.png" alt="Inbox: everything that needs you, with deadlines first"> | <img src="docs/assets/screens/pipeline.png" alt="Pipeline: every application by stage"> |
| **Inbox.** Only what needs you, deadlines first. | **Pipeline.** Every application, by stage. |
| <img src="docs/assets/screens/run.png" alt="A run: each step the assistant took, and what stopped it"> | <img src="docs/assets/screens/sources.png" alt="Sources: what the assistant knows about each website"> |
| **Run history.** Each step the assistant took, and why it stopped. | **Sources.** What it has learned about each website. |

## How I approached it

Before building anything, I described the process the way I would for a client: **what goes in, what comes out, who does it, and what hurts.**

```mermaid
mindmap
  root((Apply to a<br/>remote job))
    What goes in
      The job link
      My profile and CV
      My rules: never claim what I haven't done
      Access to each website
    What comes out
      Application sent and tracked
      Or a clear task for me
      Replies move it to the next step
    Who does it
      Before: me, by hand
      Now: the assistant
      Always me: personal and final decisions
    What hurts
      Too many websites
      No overview
      Lessons forgotten
      Inconsistent answers
      Errors without a reason
      My tasks buried
```

Then I split it into three smaller steps, each with the same questions:

| Step | What goes in | What comes out | Who does it | What hurts |
| --- | --- | --- | --- | --- |
| **Find jobs** | Job sites and my filters (remote, hires from Brazil, my tech stack) | A list of jobs worth applying to | Assistant; I approve the filters | The same job on many sites |
| **Apply** | The job, my profile and what's known about the site | Application sent, or a task for me | Assistant; I handle security checks and videos | Every site is different |
| **Follow up** | Replies by email | Each application in the right step | Assistant (planned); I reply and interview | No overview; deadlines get lost |

## What it shows about how I work

| Skill | Where it shows up |
| --- | --- |
| Understanding a process before automating it | The map above, done before any code |
| Building AI that people can trust | It never invents answers, and anything new waits for the person's approval |
| Building for others, not just for me | Open source and multi-user from the start, each person's data kept apart |
| Keeping people in control | Clear list of what only a human does |
| Making problems visible | Every step is recorded, so errors can be explained and fixed |
| Improving over time | What it learns about each website is reused next time |

This connects with my last four years, where I built a messaging service that sends email, Slack, WhatsApp and SMS through many providers and countries: different systems, one reliable process.

## Status

| | Step | What it means |
| --- | --- | --- |
| ✅ | Foundation | Online, tested, deployed |
| ✅ | Assistant tools | The assistant can track jobs, remember websites and ask for help |
| ✅ | Accounts | Anyone can sign in; each person sees only their own data |
| ✅ | Control panel | "Needs you", jobs, history, websites, profile |
| ⏳ | Past applications | Bring in the applications I already sent |
| ⏳ | Email replies | Read replies automatically and move each job forward |
| ⏳ | Real results | Publish what the system actually measured |

What I'll measure once there is enough real use:

- how often the assistant finishes an application without needing a person;
- which problems happen most, and how many it learned to avoid;
- how quickly each application shows up correctly in the tracker.

## About me

I'm **Matheus Melchiades (Matt)**, a full-stack developer based in Brazil with 8+ years of experience, working remotely with teams across Asia, Europe and Latin America. I work in TypeScript end to end: React and Next.js, Node.js and NestJS, MongoDB and Firebase. I use Claude Code every day and build my own skills and MCP servers.

I'm open to **Forward Deployed Engineer, AI engineering and full-stack roles**, remote, full-time or contract.

[LinkedIn](https://www.linkedin.com/in/matheus-maciel-developer) · [Portfolio](https://matheusmelchiades.github.io) · [GitHub](https://github.com/matheusmelchiades)

---

## For engineers

Everything below is the technical side. Setup, tests and deploy are in **[docs/setup.md](docs/setup.md)**.

### Stack

Next.js (App Router) on Vercel, Firestore through `firebase-admin`, Firebase Auth (Google sign-in), and a [Model Context Protocol](https://modelcontextprotocol.io) server over Streamable HTTP. Any MCP client can be the agent (Claude Code, Claude on the web, others).

### Architecture

```mermaid
flowchart LR
  subgraph Agents["Any MCP client"]
    CC[Claude Code + skills]
    CW[Claude on the web]
    OA[Other agents]
  end

  subgraph App["ApplyTide (Next.js on Vercel)"]
    MCP["/api/mcp<br/>stateless MCP server<br/>15 tools + workflow rules"]
    UI["Control app<br/>Needs you · Jobs · Runs · Sources · Profile · Agents"]
    DATA["lib/data/*<br/>every call takes the uid"]
  end

  DB[("Firestore<br/>users/{uid}/…")]
  H((User))

  CC & CW & OA -- "Bearer token (one per agent)" --> MCP
  H -- "Google sign-in" --> UI
  MCP --> DATA
  UI --> DATA
  DATA --> DB
```

- **One token per agent**, stored only as a SHA-256 hash. The user id comes from the token, never from tool input, so one user's agent can't touch another user's data. Read-only tokens can only look.
- **Rules travel with the server.** On connect, every agent gets the same workflow instructions. Personal rules live in each user's profile in Firestore, never in this repo.

### MCP tools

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
  actor H as User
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

### Site knowledge loop

```mermaid
flowchart LR
  R[Run on a site] --> L[site_learn<br/>field · block · tip]
  L --> P[Unconfirmed learning]
  P --> C{User reviews it<br/>in Sources}
  C -- confirm --> PB[(Site playbook)]
  C -- discard --> X[Dropped]
  PB --> N[Next run: site_get<br/>starts with what's known]
  N --> R
```

### Debugging loop

```mermaid
flowchart LR
  F[Run fails or is blocked] --> RL[Every step already in run_log<br/>secrets redacted]
  RL --> UI[Runs page shows the timeline]
  UI --> ASK["Ask the agent: 'why did run X fail?'"]
  ASK --> RG[run_get<br/>run + steps + job + playbook]
  RG --> FIX[Diagnosis and fix:<br/>retry, new playbook tip, or blocker]
  FIX --> PB[(Better playbook)]
```

### Quick connect

```bash
claude mcp add --transport http applytide https://<your-app>.vercel.app/api/mcp \
  --header "Authorization: Bearer <agent token>"
```

## License

MIT
