# ApplyTide

AI job-search agent and its control app. The agent applies and tracks every application through an MCP server; the app shows what it did and hands off to you only when it needs a human.

> Work in progress. Right now the repo holds a smoke test that checks GitHub → Vercel → Firestore end to end.

## Stack

Next.js (App Router) on Vercel, Firestore through `firebase-admin`.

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
- Errors from `/api/smoke` return a generic message; details go to the server log only.

## License

MIT
