import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let db: Firestore | undefined;
let auth: Auth | undefined;

type ServiceAccountJson = {
  project_id?: string;
  client_email?: string;
  private_key?: string;
};

// FIREBASE_SERVICE_ACCOUNT_BASE64 holds the whole service account JSON,
// base64-encoded, so it fits in one env var with no newline issues.
function readServiceAccount() {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim();
  if (!encoded) {
    throw new Error("Missing environment variable FIREBASE_SERVICE_ACCOUNT_BASE64");
  }

  let json: ServiceAccountJson;
  try {
    json = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_BASE64 is not valid base64 JSON");
  }

  const { project_id, client_email, private_key } = json;
  if (!project_id || !client_email || !private_key) {
    throw new Error("Service account JSON is missing project_id, client_email or private_key");
  }

  return { projectId: project_id, clientEmail: client_email, privateKey: private_key };
}

export function initApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;

  // Local runs against the Firebase emulators need no credentials.
  const storageBucket = process.env.FIREBASE_STORAGE_BUCKET?.trim() || undefined;
  if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || "demo-applytide";
    return initializeApp({ projectId, storageBucket: storageBucket ?? `${projectId}.appspot.com` });
  }

  const account = readServiceAccount();
  return initializeApp({ projectId: account.projectId, credential: cert(account), storageBucket });
}

export function getDb(): Firestore {
  db ??= getFirestore(initApp());
  return db;
}

/** firebase-admin Auth, used only to verify sign-ins and session cookies. */
export function getAdminAuth(): Auth {
  auth ??= getAuth(initApp());
  return auth;
}
