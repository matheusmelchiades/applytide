import "server-only";
import { getStorage } from "firebase-admin/storage";
import { initApp } from "./firestore";

/** True when a bucket is configured (FIREBASE_STORAGE_BUCKET, or the emulator). */
export function storageConfigured(): boolean {
  return Boolean(process.env.FIREBASE_STORAGE_BUCKET?.trim() || process.env.FIREBASE_STORAGE_EMULATOR_HOST);
}

/** The private bucket for user files. Only the server reads or writes it; storage.rules deny all clients. */
export function getBucket() {
  return getStorage(initApp()).bucket();
}
