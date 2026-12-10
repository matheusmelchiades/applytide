import type { Lang } from "@/lib/i18n/types";

const LOCALE: Record<Lang, string> = { en: "en-US", pt: "pt-BR" };

// Dates are shown in one zone so server and browser agree. Optional env.
const TIME_ZONE = process.env.NEXT_PUBLIC_APP_TIMEZONE || "UTC";

export function fmtDate(value: string | null | undefined, lang: Lang): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(LOCALE[lang], { month: "short", day: "numeric", timeZone: TIME_ZONE }).format(new Date(value));
}

export function fmtDateTime(value: string | null | undefined, lang: Lang): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(LOCALE[lang], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

export function fmtTime(value: string | null | undefined, lang: Lang): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(LOCALE[lang], { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: TIME_ZONE }).format(
    new Date(value),
  );
}

export function fmtLongDate(value: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], { weekday: "long", month: "short", day: "numeric", timeZone: TIME_ZONE }).format(value);
}

/** Whole days between a date and now (never negative). */
export function daysSince(value: string | null | undefined, now = Date.now()): number | null {
  if (!value) return null;
  return Math.max(0, Math.floor((now - Date.parse(value)) / 86_400_000));
}

/** Days until a YYYY-MM-DD date (negative when past). */
export function daysUntil(date: string | null | undefined, now = Date.now()): number | null {
  if (!date) return null;
  const due = Date.parse(`${date}T23:59:59Z`);
  if (Number.isNaN(due)) return null;
  return Math.ceil((due - now) / 86_400_000) - 1;
}

export function fmtDueDate(date: string, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}
