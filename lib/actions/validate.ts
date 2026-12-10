import "server-only";

/** Trimmed single-line text with no control characters, or null if empty or too long. */
export function line(value: FormDataEntryValue | null, max: number): string | null {
  const s = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "";
  return s && s.length <= max ? s : null;
}

/** Optional single line: "" when empty, null when invalid. */
export function optLine(value: FormDataEntryValue | null, max: number): string | null {
  const s = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "";
  return s.length <= max ? s : null;
}

/** Non-empty lines of a textarea, each trimmed. */
export function lines(value: FormDataEntryValue | null, maxItems: number, maxLen: number): string[] | null {
  const list = (typeof value === "string" ? value : "")
    .split("\n")
    .map((l) => l.replace(/[\u0000-\u001f\u007f]/g, " ").trim())
    .filter(Boolean);
  return list.length <= maxItems && list.every((l) => l.length <= maxLen) ? list : null;
}
