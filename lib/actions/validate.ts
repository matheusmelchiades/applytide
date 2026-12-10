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

/** Lines of "a | b | c" into up to `cols` trimmed cells. Null when any line or cell is too long. */
export function rows(value: FormDataEntryValue | null, cols: number, maxItems: number, maxLen: number): string[][] | null {
  const list = lines(value, maxItems, maxLen * cols + cols * 3);
  if (!list) return null;
  const out = list.map((l) => {
    const cells = l.split("|").map((c) => c.trim());
    // Extra pipes stay in the last cell.
    return [...cells.slice(0, cols - 1), cells.slice(cols - 1).join(" | ")].concat(Array(cols).fill("")).slice(0, cols);
  });
  return out.every((r) => r.every((c) => c.length <= maxLen)) ? out : null;
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
