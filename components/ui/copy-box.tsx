"use client";

import { useState } from "react";

/** Dark "For Claude" box: the text and a button that copies it. */
export function CopyBox({ title, text, t }: { title: string; text: string; t: { copy: string; copied: string; copyFailed: string } }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }
  return (
    <section className="paste" aria-label={title}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <h2 className="lbl" style={{ margin: 0, color: "var(--accent-bright)" }}>
          {title}
        </h2>
        <button type="button" className="go on-dark" onClick={copy}>
          {state === "copied" ? t.copied : t.copy}
        </button>
      </div>
      <pre>{text}</pre>
      <p role="status" className="mono" style={{ margin: 0, fontSize: 10.5, color: "#F6C79B", minHeight: 0 }}>
        {state === "failed" ? t.copyFailed : ""}
      </p>
    </section>
  );
}
