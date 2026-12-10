# ApplyTide

AI job-search agent and its control app. The agent applies and tracks every application through an MCP server; the app shows what it did and hands off to you only when it needs a human.

> Work in progress. The MCP server is in place; the control app is being built screen by screen.

## Stack

Next.js (App Router) on Vercel, Firestore through `firebase-admin`.

## MCP server

`POST /api/mcp` is a stateless [Model Context Protocol](https://modelcontextprotocol.io) server over Streamable HTTP. Any MCP client can use it (Claude Code, Claude on the web, other agents). Each agent gets its own token, and every write records which agent made it.

### Tools

| Group | Tool | What it does |
| --- | --- | --- |
| Profile | `profile_get` | Contact, location, CVs, years per technology, standard answers, "never claim" list |
| | `answer_find` | Closest saved answer to a form question, and whether it is confirmed |
| | `answer_save` | Save an answer or record where it was used (agent answers start unconfirmed) |
| Sites | `site_get` | Playbook for a site or ATS: access, status, fields, known blocks, learnings |
| | `site_learn` | Record a field, block or tip learned during a run |
| Jobs | `job_find` | Is this job already tracked? By link or company + title |
| | `job_upsert` | Create or update a job without duplicating it |
| | `job_set_stage` | Move a job (`queued`, `applied`, `screening`, `interview`, `offer`, `stale`, `closed`) and log the event |
| Needs you | `blocker_add` | Something only the human can do (password, CAPTCHA, video, personal question) |
| | `blocker_done` | Close it |
| Runs | `run_start`, `run_log`, `run_finish` | Open, log and close every routine (apply, search, sync, signup) |
| | `run_get` | Debug bundle: run, steps, job and playbook |

The server also sends workflow instructions and rules on connect, so every agent follows the same process. Personal data and personal rules live in Firestore (`profile/main`), never in this repo.

### Firestore collections

`agents` (token hashes), `profile`, `answers`, `sites`, `site_learnings`, `jobs`, `events`, `blockers`, `runs`, `run_logs`.

### Agent tokens

Tokens look like `at_…` and are stored only as SHA-256 hashes. Create one per agent from your machine, with the service account in `.env.local`:

```bash
npm run agent:create -- "claude-code"     # prints the token once
npm run agent:disable -- <id prefix>      # revoke it
```

### Connect Claude Code

```bash
claude mcp add --transport http applytide https://<your-app>.vercel.app/api/mcp \
  --header "Authorization: Bearer <agent token>"
```

### Test it

End-to-end test with a real MCP client and fictional data, against the emulator only:

```bash
npx firebase-tools emulators:start --only firestore --project demo-applytide
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run build && FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm start
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 MCP_URL=http://localhost:3000/api/mcp npm run test:mcp
```

## Control app

The web app is for one person: only the Google account in `OWNER_EMAIL` can sign in.

- Google sign-in runs with Firebase Auth in the browser. The ID token is sent once to a server action, which checks the account and sets an httpOnly `__session` cookie made with `firebase-admin` (`createSessionCookie`). Any other account sees "denied" and gets no cookie.
- Every page and server action verifies that cookie on the server (`lib/auth/session.ts`). `proxy.ts` only redirects visitors without a cookie to `/login`.
- `/api/mcp` keeps its bearer tokens and `/api/health` stays public.
- English first; the EN | PT switch is stored in a `lang` cookie.

### Run it locally

```bash
npx firebase-tools emulators:start --only firestore,auth --project demo-applytide
```

Create `.env.local` (git-ignored) with fake emulator values:

```bash
FIREBASE_PROJECT_ID=demo-applytide
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
OWNER_EMAIL=owner@example.com
NEXT_PUBLIC_FIREBASE_API_KEY=demo-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-applytide.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-applytide
NEXT_PUBLIC_FIREBASE_APP_ID=demo-app
NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
```

Then `npm run dev` and sign in on `/login` with the emulator's fake Google account `owner@example.com`.

## Smoke test endpoints

| Route | What it does |
| --- | --- |
| `GET /api/health` | Returns `{ ok, commit, region }`. No database call. |
| `POST /api/smoke` | Needs `Authorization: Bearer <SMOKE_TOKEN>`. Writes a doc to `_smoke/{id}`, reads it back, returns `{ ok, id, roundTripMs }`. |

## Run locally (Firestore emulator)

Requires Node 20+ and Java 11+ for the emulator.

```bash
npm install
npx firebase-tools emulators:start --only firestore --project demo-applytide
```

In another terminal:

```bash
FIREBASE_PROJECT_ID=demo-applytide \
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
SMOKE_TOKEN=local-test-token \
npm run dev

curl localhost:3000/api/health
curl -X POST -H "Authorization: Bearer local-test-token" localhost:3000/api/smoke
```

## Deploy on Vercel

1. Import this repo in Vercel (framework: Next.js, defaults are fine).
2. In Firebase, create a service account key (Project settings → Service accounts → Generate new private key). Keep the JSON file off the repo and out of chats.
3. Encode it on one line and copy it to the clipboard (macOS):

   ```bash
   base64 -i ~/Downloads/your-key.json | tr -d '\n' | pbcopy
   ```

   In Vercel → Project Settings → Environment Variables, add:

   | Variable | Value |
   | --- | --- |
   | `FIREBASE_SERVICE_ACCOUNT_BASE64` | the base64 string from the clipboard |
   | `SMOKE_TOKEN` | any long random string, e.g. `openssl rand -hex 32` |

4. Redeploy. Functions run in `iad1` (set in `vercel.json`), close to a Firestore database in `us-east1`.

Check it:

```bash
curl https://<your-app>.vercel.app/api/health
curl -X POST -H "Authorization: Bearer <SMOKE_TOKEN>" https://<your-app>.vercel.app/api/smoke
```

## Security notes

- `.env*` files and service account JSON files are git-ignored. Only `.env.example` is committed.
- Personal data (profile, jobs, answers) lives in Firestore, never in this repo.
- Errors return a generic message; details go to the server log only.
- MCP tokens are hashed; `run_log` redacts secret-looking keys (password, token, otp, code…) before storing.

## License

MIT
