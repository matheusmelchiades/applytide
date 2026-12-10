"use client";

import { useActionState, useId } from "react";
import type { ActionResult } from "@/lib/actions/jobs";
import { saveBasicsAction } from "@/lib/actions/profile";

type Labels = {
  name: string;
  headline: string;
  headlineHint: string;
  location: string;
  email: string;
  neverClaim: string;
  neverClaimHint: string;
  saveProfile: string;
  profileSaved: string;
  saving: string;
  invalid: string;
  notFound: string;
  failed: string;
};

export type Basics = { name: string; headline: string; location: string; email: string; neverClaim: string[] };

export function ProfileBasicsForm({ initial, t }: { initial: Basics; t: Labels }) {
  const id = useId();
  const [state, action, pending] = useActionState<ActionResult, FormData>(saveBasicsAction, null);
  const field = (name: keyof Basics, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="field">
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <input id={`${id}-${name}`} className="input" name={name} defaultValue={initial[name] as string} {...extra} />
    </div>
  );
  return (
    <form action={action} className="col" style={{ gap: 12 }}>
      {field("name", t.name, { required: true, maxLength: 120, autoComplete: "name" })}
      {field("headline", t.headline, { maxLength: 200, placeholder: t.headlineHint })}
      {field("location", t.location, { maxLength: 200, autoComplete: "address-level2" })}
      {field("email", t.email, { type: "email", maxLength: 200, autoComplete: "email" })}
      <div className="field">
        <label htmlFor={`${id}-never`}>{t.neverClaim}</label>
        <textarea id={`${id}-never`} className="textarea" name="neverClaim" defaultValue={initial.neverClaim.join("\n")} aria-describedby={`${id}-never-hint`} />
        <span id={`${id}-never-hint`} className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
          {t.neverClaimHint}
        </span>
      </div>
      <button type="submit" className="btn" disabled={pending} aria-busy={pending}>
        {pending ? t.saving : t.saveProfile}
      </button>
      <p role="status" className="mono" style={{ margin: 0, fontSize: 11, minHeight: 14, color: state && !state.ok ? "var(--danger)" : "var(--ink-muted)" }}>
        {state ? (state.ok ? t.profileSaved : t[state.error]) : ""}
      </p>
    </form>
  );
}
