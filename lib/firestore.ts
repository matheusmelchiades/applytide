import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let db: Firestore | undefined;

function requireEnv(name: string): string {
  // Values pasted into dashboards often carry a trailing newline or spaces.
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function initApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;

  const projectId = requireEnv("FIREBASE_PROJECT_ID");

  // Local runs against the Firestore emulator need no credentials.
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return initializeApp({ projectId });
  }

  return initializeApp({
    credential: cert({
      projectId,
      clientEmail: requireEnv("FIREBASE_CLIENT_EMAIL"),
      // Vercel stores the key on one line with literal "\n" sequences.
      privateKey: requireEnv("FIREBASE_PRIVATE_KEY").replace(/\\n/g, "\n"),
    }),
  });
}

export function getDb(): Firestore {
  db ??= getFirestore(initApp());
  return db;
}
