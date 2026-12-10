"use client";

import { useState } from "react";

/** Small "Copy" button. `dark` is for dark panels. */
export function CopyButton({ text, t, dark = false, onBeforeCopy }: { text: string; t: { copy: string; copied: string }; dark?: boolean; onBeforeCopy?: () => boolean }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (onBeforeCopy && !onBeforeCopy()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button type="button" className={`copy${dark ? " on-dark" : ""}`} onClick={copy} aria-live="polite">
      {copied ? t.copied : t.copy}
    </button>
  );
}
