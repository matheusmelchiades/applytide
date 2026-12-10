import "server-only";
import { Timestamp } from "firebase-admin/firestore";

/** Firestore Timestamp (or anything else) → ISO string or null, safe to pass to client components. */
export function iso(value: unknown): string | null {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return value;
  return null;
}

export function ms(value: string | null | undefined): number {
  return value ? Date.parse(value) : 0;
}

export function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export function strList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export const PAGE_SIZE = 15;

export type Page<T> = { items: T[]; page: number; pages: number; total: number; from: number; to: number };

/** In-memory pagination; `page` is 1-based and clamped. */
export function paginate<T>(all: T[], page: number, size = PAGE_SIZE): Page<T> {
  const pages = Math.max(1, Math.ceil(all.length / size));
  const current = Math.min(Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1), pages);
  const start = (current - 1) * size;
  const items = all.slice(start, start + size);
  return { items, page: current, pages, total: all.length, from: all.length ? start + 1 : 0, to: start + items.length };
}

/** A problem the caller can act on (missing record, bad input). Its message is safe to show to an agent. */
export class DataError extends Error {}

/** Log the details, throw something generic. */
export function fail(where: string, error: unknown): never {
  console.error(`${where} failed`, error);
  throw new Error("Request failed");
}
