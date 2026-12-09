import { createHash } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Lowercase, strip accents and punctuation, collapse spaces. */
export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Host without "www.", e.g. "https://www.getonbrd.com/jobs/x" → "getonbrd.com". */
export function siteKey(input: string): string {
  const raw = input.trim().toLowerCase();
  try {
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    return url.hostname.replace(/^www\./, "");
  } catch {
    return raw.replace(/^www\./, "");
  }
}

/** Stable key for a job URL: host + path, no query, hash or trailing slash. */
export function urlKey(input: string): string {
  try {
    const url = new URL(input.trim());
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "");
    return `${host}${path}`;
  } catch {
    return input.trim().toLowerCase();
  }
}

const STOPWORDS = new Set([
  "a", "an", "the", "of", "to", "in", "on", "for", "and", "or", "is", "are", "do", "you",
  "your", "with", "how", "what", "which", "many", "have", "has", "o", "a", "de", "do", "da",
  "em", "e", "que", "qual", "quantos", "voce", "sua", "seu",
]);

export function keywords(value: string): string[] {
  return [...new Set(normalizeText(value).split(" ").filter((w) => w.length > 1 && !STOPWORDS.has(w)))];
}

/** Jaccard similarity between keyword sets, 0..1. */
export function similarity(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  const shared = a.filter((w) => setB.has(w)).length;
  return shared / (a.length + b.length - shared);
}

const SECRET_KEY = /pass(word)?|secret|token|otp|one.?time|verification.?code|cvv|card|iban|ssn|cpf/i;

/** Replace values under secret-looking keys before anything is stored. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([k, v]) => [
      k,
      SECRET_KEY.test(k) ? "[redacted]" : redact(v, depth + 1),
    ]),
  );
}

/** Convert Firestore Timestamps to ISO strings so results are plain JSON. */
export function plain<T>(value: T): T {
  if (value instanceof Timestamp) return value.toDate().toISOString() as T;
  if (Array.isArray(value)) return value.map(plain) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, plain(v)]),
    ) as T;
  }
  return value;
}

export function millis(value: unknown): number {
  return value instanceof Timestamp ? value.toMillis() : 0;
}
