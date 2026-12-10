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
  keep: string;
  revoking: string;
  errors: { invalid: string; notFound: string; failed: string };
};

/** One agent: name, access, dates, and Revoke with an inline confirm. */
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

  return (
    <li className={`agent${a.disabled ? " off" : ""}`}>
      <div className="agent-head">
        <span className="mono agent-name">{a.name}</span>
        {a.disabled ? (
          <span className="chip neutral">{labels.revoked}</span>
        ) : (
          <span className={a.access === "rw" ? "chip outline" : "chip neutral"}>{labels[a.access]}</span>
        )}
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
            {labels.viewRuns} →
          </Link>
          <button type="button" className="go danger" aria-expanded={false} aria-controls={`${id}-confirm`} onClick={() => setConfirming(true)}>
            {labels.revoke}
          </button>
        </div>
      )}
      {!a.disabled && confirming && (
        <div id={`${id}-confirm`} className="confirm-box" role="group" aria-label={labels.revoke}>
          <p style={{ margin: 0 }}>{labels.revokeConfirm.replace("{name}", a.name)}</p>
          <div className="row-actions" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn ghost" disabled={pending} onClick={() => (setConfirming(false), setError(null))}>
              {labels.keep}
            </button>
            <button type="button" className="btn danger" disabled={pending} aria-busy={pending} onClick={revoke}>
              {pending ? labels.revoking : labels.revokeNow}
            </button>
          </div>
        </div>
      )}
      <p role="status" className="mono" style={{ margin: 0, fontSize: 11, color: "var(--danger)", minHeight: 0 }}>
        {error ?? ""}
      </p>
    </li>
  );
}
