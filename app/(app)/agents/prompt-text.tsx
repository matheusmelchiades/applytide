import type { Seg } from "@/lib/prompts";

/** A prompt with injected values highlighted and placeholders dashed. */
export function PromptText({ segs, dark = false }: { segs: Seg[]; dark?: boolean }) {
  return (
    <p className={`prompt-segs${dark ? " on-dark" : ""}`}>
      {segs.map((s, i) =>
        s.kind === "text" ? (
          s.t
        ) : (
          <span key={i} className={s.kind === "in" ? "tok-in" : "tok-ph"}>
            {s.t}
          </span>
        ),
      )}
    </p>
  );
}
