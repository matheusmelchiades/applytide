"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Chevron } from "@/components/ui/bits";
import { CopyButton } from "@/components/ui/copy-button";
import { fillSegs, injected, PH, placeholder, PROMPTS, segsToText, type Value } from "@/lib/prompts";
import { PromptText } from "./prompt-text";

export type PromptCardKind = "apply" | "profile" | "debug";

export type PromptCardLabels = {
  title: string;
  when: string;
  field?: string;
  fieldPh?: string;
  check?: string;
  note?: string;
  error?: string;
};

type Common = { copy: string; copied: string; seePrompt: string };

/**
 * A ready-made prompt with its own input. What the user types is injected
 * into the text and highlighted; a required input left empty blocks Copy.
 */
export function PromptCard({
  kind,
  name,
  questions,
  labels,
  t,
}: {
  kind: PromptCardKind;
  name: string;
  questions: string[];
  labels: PromptCardLabels;
  t: Common;
}) {
  const [value, setValue] = useState("");
  const [anyway, setAnyway] = useState(false);
  const [tried, setTried] = useState(false);
  const id = useId();
  const v = value.trim();
  const who: Value = name ? injected(name) : { t: "the user", kind: "in" };

  const segs =
    kind === "apply"
      ? fillSegs(PROMPTS.apply, { link: v ? injected(v) : placeholder(PH.link), anyway: anyway ? injected(PROMPTS.applyAnyway) : null })
      : kind === "debug"
        ? fillSegs(PROMPTS.debug, { run: v ? injected(v) : placeholder(PH.run) })
        : [
            ...fillSegs(PROMPTS.profile.split("{questions}")[0], { name: who }),
            ...(questions.length ? [{ t: PROMPTS.profileQuestions, kind: "text" as const }, { t: questions.join(" · "), kind: "in" as const }] : []),
            ...fillSegs(PROMPTS.profile.split("{questions}")[1], { paste: v ? injected(v) : placeholder(PH.paste) }),
          ];
  const required = kind !== "profile";
  const missing = required && !v;
  const bad = tried && missing;

  return (
    <div className="prompt-card">
      <div className="prompt-head" style={{ alignItems: "flex-start" }}>
        <span style={{ minWidth: 0 }}>
          <h3 className="display" style={{ margin: 0, fontSize: 15 }}>
            {labels.title}
          </h3>
          <span className="muted" style={{ display: "block", fontSize: 12.5, lineHeight: 1.5, marginTop: 4 }}>
            {labels.when}
          </span>
        </span>
        <CopyButton
          text={segsToText(segs)}
          t={t}
          onBeforeCopy={() => {
            setTried(true);
            return !missing;
          }}
        />
      </div>

      {labels.field && (
        <div className="field">
          <label htmlFor={`${id}-v`}>{labels.field}</label>
          {kind === "profile" ? (
            <textarea
              id={`${id}-v`}
              className="textarea"
              rows={3}
              value={value}
              placeholder={labels.fieldPh}
              maxLength={20000}
              onChange={(e) => setValue(e.target.value)}
            />
          ) : (
            <input
              id={`${id}-v`}
              className="input"
              value={value}
              placeholder={labels.fieldPh}
              maxLength={500}
              aria-invalid={bad || undefined}
              aria-describedby={bad ? `${id}-err` : undefined}
              onChange={(e) => setValue(e.target.value)}
            />
          )}
        </div>
      )}

      {labels.check && (
        <label className="check" style={{ fontSize: 13, color: "var(--ink)" }}>
          <input type="checkbox" checked={anyway} onChange={(e) => setAnyway(e.target.checked)} />
          {labels.check}
        </label>
      )}

      {labels.note && questions.length > 0 && (
        <Link href="/" className="mono prompt-note">
          {labels.note}
        </Link>
      )}

      {bad && labels.error && (
        <p id={`${id}-err`} role="alert" className="form-err">
          {labels.error}
        </p>
      )}

      <details className="prompt-fold">
        <summary>
          {t.seePrompt}
          <Chevron />
        </summary>
        <PromptText segs={segs} />
      </details>
    </div>
  );
}
