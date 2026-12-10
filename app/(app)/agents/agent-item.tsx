"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { revokeAgentAction } from "@/lib/actions/agents";

export type AgentView = { id: string; name: string; access: "rw" | "ro"; disabled: boolean; meta: string };

type Labels = {
  rw: string;
  ro: string;
  revoked: string;
  viewRuns: string;
  revoke: string;
  revokeConfirm: string;
  revokeNow: string;
  cancel: string;
  revoking: string;
  errors: { invalid: string; notFound: string; failed: string };
};

/** One agent: name, access chip, dates, and Revoke with an inline confirm. */
export function AgentItem({ a, labels }: { a: AgentView; labels: Labels }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();

  const revoke = () =>
    start(async () => {
      const res = await revokeAgentAction(a.id);
      if (res?.ok) {
        setError(null);
        setConfirming(false);
      } else setError(labels.errors[res?.error ?? "failed"]);
    });

  const chip = a.disabled ? "off" : a.access;
  return (
    <li className={`agent${a.disabled ? " off" : ""}`}>
      <div className="agent-head">
        <span className="mono agent-name">{a.name}</span>
        <span className={`agent-chip ${chip}`}>{a.disabled ? labels.revoked : labels[a.access]}</span>
      </div>
      <div className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
        {a.meta}
      </div>
      <div className="mono muted" style={{ fontSize: 10.5 }}>
        id {a.id.slice(0, 12)}…
      </div>
      {!a.disabled && !confirming && (
        <div className="row-actions">
          <Link className="go" href={`/runs?aid=${a.id.slice(0, 12)}`}>
            {labels.viewRuns}
          </Link>
          <button type="button" className="copy danger-text" aria-expanded={false} aria-controls={`${id}-confirm`} onClick={() => setConfirming(true)}>
            {labels.revoke}
          </button>
        </div>
      )}
      {!a.disabled && confirming && (
        <div id={`${id}-confirm`} role="alert" className="confirm-box">
          <p style={{ margin: 0 }}>{labels.revokeConfirm.replace("{name}", a.name)}</p>
          <div className="row-actions" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="copy" disabled={pending} onClick={() => (setConfirming(false), setError(null))}>
              {labels.cancel}
            </button>
            <button type="button" className="copy danger" disabled={pending} aria-busy={pending} onClick={revoke}>
              {pending ? labels.revoking : labels.revokeNow}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="status" className="form-err">
          {error}
        </p>
      )}
    </li>
  );
}
