import "server-only";
import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getBucket, storageConfigured } from "@/lib/storage";
import { userCol } from "./db";
import { DataError, fail, iso } from "./util";

/** Largest CV accepted. Vercel functions take request bodies up to 4.5 MB. */
export const CV_MAX_BYTES = 4 * 1024 * 1024;
/** How long a download link handed to an agent stays valid. */
const LINK_MINUTES = 15;

/**
 * A CV file kept in the private bucket. Its metadata lives in profile/main as `cvFiles`,
 * apart from `cvs` (named links), so editing the links never drops a file.
 */
export type CvFile = { id: string; name: string; note: string; size: number; uploadedAt: string | null };

type Stored = { id: string; name: string; note: string; size: number; path: string; uploadedAt: unknown };

const profileRef = (uid: string) => userCol(uid, "profile").doc("main");
const pathFor = (uid: string, id: string) => `users/${uid}/cvs/${id}.pdf`;

function storedList(data: Record<string, unknown> | undefined): Stored[] {
  const raw = data?.cvFiles;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (f): f is Stored => typeof f === "object" && f !== null && typeof f.id === "string" && typeof f.path === "string",
  );
}

const toPublic = (f: Stored): CvFile => ({ id: f.id, name: f.name, note: f.note ?? "", size: f.size, uploadedAt: iso(f.uploadedAt) });

export async function listCvFiles(uid: string): Promise<CvFile[]> {
  try {
    const snap = await profileRef(uid).get();
    return storedList(snap.data()).map(toPublic);
  } catch (error) {
    fail("listCvFiles", error);
  }
}

/** True for a PDF: the bytes start with "%PDF-". */
export function isPdf(bytes: Uint8Array): boolean {
  return bytes.length > 5 && Buffer.from(bytes.subarray(0, 5)).toString("latin1") === "%PDF-";
}

export async function addCvFile(uid: string, input: { name: string; note: string; bytes: Uint8Array }, actor: string): Promise<CvFile> {
  if (!storageConfigured()) throw new DataError("File storage is not set up.");
  if (!input.name.trim()) throw new DataError("Give the CV a name.");
  if (input.bytes.length > CV_MAX_BYTES) throw new DataError("The file is larger than 4 MB.");
  if (!isPdf(input.bytes)) throw new DataError("Only PDF files are accepted.");
  const id = randomUUID();
  const path = pathFor(uid, id);
  try {
    await getBucket()
      .file(path)
      .save(Buffer.from(input.bytes), { contentType: "application/pdf", resumable: false, metadata: { cacheControl: "private, no-store" } });
    const entry: Stored = {
      id,
      name: input.name.trim().slice(0, 120),
      note: input.note.trim().slice(0, 500),
      size: input.bytes.length,
      path,
      uploadedAt: new Date(),
    };
    const ref = profileRef(uid);
    await ref.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const files = [...storedList(snap.data()), entry];
      const stamp = { cvFiles: files, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor };
      if (snap.exists) tx.update(ref, stamp);
      else tx.set(ref, stamp);
    });
    return toPublic(entry);
  } catch (error) {
    // Don't leave a file nobody points to.
    await getBucket().file(path).delete({ ignoreNotFound: true }).catch(() => {});
    fail("addCvFile", error);
  }
}

export async function removeCvFile(uid: string, id: string, actor: string): Promise<void> {
  const ref = profileRef(uid);
  let removed: Stored | undefined;
  try {
    await ref.firestore.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const files = storedList(snap.data());
      removed = files.find((f) => f.id === id);
      if (!removed) return;
      tx.update(ref, { cvFiles: files.filter((f) => f.id !== id), updatedAt: FieldValue.serverTimestamp(), updatedBy: actor });
    });
  } catch (error) {
    fail("removeCvFile", error);
  }
  if (!removed) throw new DataError("CV not found.");
  // The path comes from the user's own profile, so it is always under users/{uid}/.
  await getBucket().file(removed.path).delete({ ignoreNotFound: true });
}

async function findStored(uid: string, id: string): Promise<Stored | null> {
  const snap = await profileRef(uid).get();
  return storedList(snap.data()).find((f) => f.id === id) ?? null;
}

/** The file's bytes, for the signed-in user's own download. */
export async function readCvFile(uid: string, id: string): Promise<{ name: string; bytes: Buffer } | null> {
  const f = await findStored(uid, id);
  if (!f) return null;
  const [bytes] = await getBucket().file(f.path).download();
  return { name: f.name, bytes };
}

/** A short-lived download link for an agent. On the emulator, its plain media URL. */
export async function cvFileLink(uid: string, id: string): Promise<{ url: string; expiresAt: string } | null> {
  const f = await findStored(uid, id);
  if (!f) return null;
  const expires = Date.now() + LINK_MINUTES * 60 * 1000;
  const emulator = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  if (emulator) {
    const bucket = getBucket().name;
    return {
      url: `http://${emulator}/v0/b/${bucket}/o/${encodeURIComponent(f.path)}?alt=media`,
      expiresAt: new Date(expires).toISOString(),
    };
  }
  const [url] = await getBucket().file(f.path).getSignedUrl({ action: "read", expires, version: "v4" });
  return { url, expiresAt: new Date(expires).toISOString() };
}

/** The file as base64, for agents that can't download (capped by CV_MAX_BYTES). */
export async function cvFileBase64(uid: string, id: string): Promise<string | null> {
  const file = await readCvFile(uid, id);
  return file ? file.bytes.toString("base64") : null;
}
