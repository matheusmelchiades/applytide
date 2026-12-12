# ApplyTide — setup and internals

How to run, test and deploy ApplyTide, and how data and auth are laid out. For what the project is and why it exists, see the [README](../README.md).

## MCP server

### Firestore layout

- `users/{uid}`: `{ email, name, createdAt, lastSeenAt }`, created on the first sign-in.
- `users/{uid}/…`: `profile/main`, `answers`, `sites`, `site_learnings`, `jobs`, `events`, `blockers`, `runs`, `run_logs`.
- `agents/{sha256(token)}`: `{ uid, name, access: "rw" | "ro", disabled, createdAt, lastUsedAt }`. A missing `access` means `rw`; a token without `uid` is refused.

CV files live in Firebase Storage at `users/{uid}/cvs/{id}.pdf`; their names and sizes are in `profile/main` as `cvFiles`. Only the server reads or writes them, and `storage.rules` denies every client. Agents get a file through `cv_get`: a signed link that expires in 15 minutes, or the bytes as base64.

Paths are built only in `lib/data/db.ts`; pages, server actions and MCP tools all go through `lib/data/*`, which always takes the uid. `firestore.rules` denies every client read and write: the server uses the Admin SDK, and the browser uses Firebase for sign-in only.

### Agent tokens

Tokens look like `at_…` and are stored only as SHA-256 hashes. Each user creates their own on `/welcome` (and on the Agents page). From your machine, with the service account in `.env.local`:

```bash
npm run agent:create -- <uid> "claude-code" [rw|ro]   # prints the token once
npm run agent:disable -- <id prefix>                  # revoke it
```

### Connect Claude Code

```bash
claude mcp add --transport http applytide https://<your-app>.vercel.app/api/mcp \
  --header "Authorization: Bearer <agent token>"
```

### Test it

End-to-end test with a real MCP client and fictional data, against the emulator only. It also checks that one user's token can't read or change another user's data (even with their ids) and that read-only tokens can't write:

```bash
npx firebase-tools emulators:start --only firestore --project demo-applytide
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run build && FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm start
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 MCP_URL=http://localhost:3000/api/mcp npm run test:mcp
```

## Control app

Anyone with a Google account can sign in and gets their own empty workspace; a first sign-in lands on `/welcome` (fill in the profile, create the first agent token).

- Google sign-in runs with Firebase Auth in the browser. The ID token is sent once to a server action, which requires a verified email, checks the optional allowlist `ALLOWED_EMAILS` (comma-separated; empty means open), creates `users/{uid}` on the first sign-in and sets an httpOnly `__session` cookie made with `firebase-admin` (`createSessionCookie`). An account that isn't allowed sees "denied" and gets no cookie.
- The uid comes only from the verified session cookie (`requireUser()` in `lib/auth/session.ts`), never from a form, body or URL. Removing an email from `ALLOWED_EMAILS` also ends that account's sessions.
- Every page and server action verifies that cookie on the server (`lib/auth/session.ts`). `proxy.ts` only redirects visitors without a cookie to `/login`.
- `/api/mcp` keeps its bearer tokens and `/api/health` stays public.
- English first; the EN | PT switch is stored in a `lang` cookie.

### Run it locally

```bash
npx firebase-tools emulators:start --only firestore,auth,storage --project demo-applytide
```

Create `.env.local` (git-ignored) with fake emulator values:

```bash
FIREBASE_PROJECT_ID=demo-applytide
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199
NEXT_PUBLIC_FIREBASE_API_KEY=demo-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-applytide.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-applytide
NEXT_PUBLIC_FIREBASE_APP_ID=demo-app
NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
```

Fill the emulators with two fictional users (Alex Example and Sam Sample, each with their own workspace and agents):

```bash
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 npm run seed:emulator
```

Then `npm run dev` and sign in on `/login`: the emulator's Google popup lists both, or add any new fake account to get an empty workspace.

### Move the single-user data to your account

Data from before multi-user lives in top-level collections. After your first sign-in, copy it into your workspace (it keeps document ids, links existing agent tokens to you, is safe to re-run and deletes nothing):

```bash
npm run migrate:user -- <your uid> --dry-run
npm run migrate:user -- <your uid>
```

Your uid is in Firebase console → Authentication → Users. Run it before filling in the profile on `/welcome`, or your old profile is left aside. Once the app looks right, you can delete the old top-level collections yourself.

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
   | `FIREBASE_STORAGE_BUCKET` | your bucket, e.g. `<project>.firebasestorage.app` (Firebase console → Storage). Without it, CV upload is off |

   CV upload needs Firebase Storage turned on for the project (Firebase console → Storage → Get started; new buckets need the Blaze plan). The service account already has access. Deploy the deny-all rules with `npx firebase-tools deploy --only storage --project <your project>`.

4. Redeploy. Functions run in `iad1` (set in `vercel.json`), close to a Firestore database in `us-east1`.

Check it:

```bash
curl https://<your-app>.vercel.app/api/health
curl -X POST -H "Authorization: Bearer <SMOKE_TOKEN>" https://<your-app>.vercel.app/api/smoke
```

## Security notes

- `.env*` files and service account JSON files are git-ignored. Only `.env.example` is committed.
- Personal data (profile, jobs, answers) lives in Firestore, never in this repo.
- Deploy the rules with `npx firebase-tools deploy --only firestore:rules,storage --project <your project>`.
- CV files are private: no public URL, `storage.rules` deny all clients, and agents only get links that expire in 15 minutes.
- Errors return a generic message; details go to the server log only.
- Each user's data lives under `users/{uid}`; the uid comes only from the verified session or the MCP token. `firestore.rules` denies all client access.
- MCP tokens are hashed; `run_log` redacts secret-looking keys (password, token, otp, code…) before storing.
