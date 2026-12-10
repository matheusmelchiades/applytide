"use client";

import { useActionState, useId } from "react";
import { createAgentAction, type CreateAgentResult } from "@/lib/actions/agents";
import { CopyBox } from "@/components/ui/copy-box";

export type NewAgentLabels = {
  agentName: string;
  agentNameHint: string;
  access: string;
  accessRw: string;
  accessRo: string;
  createAgent: string;
  creating: string;
  tokenTitle: string;
  tokenLead: string;
  token: string;
  command: string;
  copy: string;
  copied: string;
  copyFailed: string;
  invalid: string;
  limit: string;
  failed: string;
};

/** Create an MCP token. The token and the `claude mcp add` line are shown once, right here. */
export function NewAgentForm({ mcpUrl, t }: { mcpUrl: string; t: NewAgentLabels }) {
  const id = useId();
  const [state, action, pending] = useActionState<CreateAgentResult, FormData>(createAgentAction, null);
  const copy = { copy: t.copy, copied: t.copied, copyFailed: t.copyFailed };

  return (
    <div className="col" style={{ gap: 14 }}>
      <form action={action} className="col" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor={`${id}-name`}>{t.agentName}</label>
          <input id={`${id}-name`} className="input" name="name" required maxLength={80} autoComplete="off" placeholder={t.agentNameHint} />
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <legend className="lbl muted" style={{ padding: 0, marginBottom: 2 }}>
            {t.access}
          </legend>
          <label className="radio-row">
            <input type="radio" name="access" value="rw" defaultChecked />
            <span>{t.accessRw}</span>
          </label>
          <label className="radio-row">
            <input type="radio" name="access" value="ro" />
            <span>{t.accessRo}</span>
          </label>
        </fieldset>
        <button type="submit" className="btn" disabled={pending} aria-busy={pending}>
          {pending ? t.creating : t.createAgent}
        </button>
        <p role="status" className="mono" style={{ margin: 0, fontSize: 11, minHeight: 14, color: "var(--danger)" }}>
          {state && !state.ok ? t[state.error] : ""}
        </p>
      </form>
      {state?.ok && (
        <div className="col" style={{ gap: 10 }} aria-live="polite">
          <div className="notice">
            <strong>{t.tokenTitle}</strong> {t.tokenLead}
          </div>
          <CopyBox title={`${t.token} · ${state.name}`} text={state.token} t={copy} />
          <CopyBox
            title={t.command}
            text={`claude mcp add --transport http applytide ${mcpUrl} \\\n  --header "Authorization: Bearer ${state.token}"`}
            t={copy}
          />
        </div>
      )}
    </div>
  );
}
