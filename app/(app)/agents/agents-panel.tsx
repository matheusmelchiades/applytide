"use client";

import { useActionState, useId, useState, type ReactNode } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { createAgentAction, type CreateAgentResult } from "@/lib/actions/agents";

export type AgentsPanelLabels = {
  title: string;
  help: string;
  newAgent: string;
  close: string;
  nameLabel: string;
  permLabel: string;
  rw: string;
  ro: string;
  rwHelp: string;
  roHelp: string;
  nameRequired: string;
  cancel: string;
  generate: string;
  generating: string;
  revealTitle: string;
  revealHelp: string;
  token: string;
  command: string;
  done: string;
  copy: string;
  copied: string;
  errors: { invalid: string; limit: string; failed: string };
};

/** "Agents with access": header with New agent, the create form, the one-time token, then the list. */
export function AgentsPanel({ mcpUrl, t, children }: { mcpUrl: string; t: AgentsPanelLabels; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [perm, setPerm] = useState<"rw" | "ro">("rw");
  const [localErr, setLocalErr] = useState("");
  const [state, action, pending] = useActionState<CreateAgentResult, FormData>(createAgentAction, null);
  // The token shows until dismissed; it lives only in this action state.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const revealed = state?.ok && state.token !== dismissed ? state : null;

  const err = localErr || (state && !state.ok ? t.errors[state.error] : "");
  const close = () => {
    setOpen(false);
    setLocalErr("");
    setName("");
    if (state?.ok) setDismissed(state.token);
  };

  return (
    <section className="col" aria-labelledby={`${id}-h`} style={{ gap: 12 }}>
      <div className="sec-head">
        <h2 id={`${id}-h`} className="lbl" style={{ margin: 0 }}>
          {t.title}
        </h2>
        <span className="rule" aria-hidden="true" />
        <button type="button" className="copy dark" aria-expanded={open} aria-controls={`${id}-form`} onClick={() => (open ? close() : setOpen(true))}>
          {open ? t.close : t.newAgent}
        </button>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55 }}>
        {t.help}
      </p>

      {open && !revealed && (
        <form
          id={`${id}-form`}
          action={action}
          className="agent-form"
          onSubmit={(e) => {
            if (!name.trim()) {
              e.preventDefault();
              setLocalErr(t.nameRequired);
            }
          }}
        >
          <div className="field">
            <label htmlFor={`${id}-name`} className="mono" style={{ fontSize: 10.5 }}>
              {t.nameLabel}
            </label>
            <input
              id={`${id}-name`}
              name="name"
              className="input mono"
              value={name}
              maxLength={80}
              autoComplete="off"
              spellCheck={false}
              placeholder="claude-code-notebook"
              aria-invalid={Boolean(localErr) || undefined}
              onChange={(e) => {
                setName(e.target.value);
                setLocalErr("");
              }}
            />
          </div>
          <div role="radiogroup" aria-label={t.permLabel} className="col" style={{ gap: 6 }}>
            <span className="mono muted" style={{ fontSize: 10.5 }}>
              {t.permLabel}
            </span>
            <div className="perm-row">
              {(["rw", "ro"] as const).map((p) => (
                <button key={p} type="button" role="radio" aria-checked={perm === p} className={`tab${perm === p ? " on" : ""}`} onClick={() => setPerm(p)}>
                  {t[p]}
                </button>
              ))}
            </div>
            <input type="hidden" name="access" value={perm} />
            <span className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
              {perm === "ro" ? t.roHelp : t.rwHelp}
            </span>
          </div>
          {err && (
            <p role="alert" className="form-err">
              {err}
            </p>
          )}
          <div className="row-actions" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="copy" onClick={close}>
              {t.cancel}
            </button>
            <button type="submit" className="copy accent" disabled={pending} aria-busy={pending}>
              {pending ? t.generating : t.generate}
            </button>
          </div>
        </form>
      )}

      {revealed && (
        <div role="status" className="reveal">
          <div>
            <span className="lbl" style={{ display: "block", color: "var(--accent-bright)" }}>
              {t.revealTitle}
            </span>
            <span className="on-panel-muted" style={{ display: "block", fontSize: 12.5, marginTop: 6, lineHeight: 1.5 }}>
              {t.revealHelp}
            </span>
          </div>
          <div className="col" style={{ gap: 6 }}>
            <span className="mono on-panel-muted" style={{ fontSize: 10.5 }}>
              {t.token} · {revealed.name}
            </span>
            <div className="reveal-row">
              <pre>{revealed.token}</pre>
              <CopyButton text={revealed.token} t={t} dark />
            </div>
          </div>
          <div className="col" style={{ gap: 6 }}>
            <span className="mono on-panel-muted" style={{ fontSize: 10.5 }}>
              {t.command}
            </span>
            <div className="reveal-row">
              <pre>{`claude mcp add --transport http applytide ${mcpUrl} \\\n  --header "Authorization: Bearer ${revealed.token}"`}</pre>
              <CopyButton text={`claude mcp add --transport http applytide ${mcpUrl} \\\n  --header "Authorization: Bearer ${revealed.token}"`} t={t} dark />
            </div>
          </div>
          <button type="button" className="copy accent" style={{ alignSelf: "flex-end" }} onClick={close}>
            {t.done}
          </button>
        </div>
      )}

      {children}
    </section>
  );
}
