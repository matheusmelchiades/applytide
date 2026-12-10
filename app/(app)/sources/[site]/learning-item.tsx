"use client";

import { useId, useState, useTransition } from "react";
import { confirmLearningAction, deleteLearningAction, editLearningAction } from "@/lib/actions/sites";
import type { ActionResult } from "@/lib/actions/jobs";
import type { Learning } from "@/lib/data/sites";
import { LEARNING_KINDS } from "@/lib/domain";

type Labels = {
  kinds: Record<(typeof LEARNING_KINDS)[number], string>;
  confirmed: string;
  unconfirmed: string;
  suspect: string;
  by: string;
  evidence: string;
  kind: string;
  text: string;
  confirm: string;
  edit: string;
  delete: string;
  save: string;
  cancel: string;
  deleteConfirm: string;
  yesDelete: string;
  errors: { invalid: string; notFound: string; failed: string };
};

export function LearningItem({ l, labels }: { l: Learning; labels: Labels }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [kind, setKind] = useState(l.kind);
  const [text, setText] = useState(l.text);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();

  const act = (fn: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (res?.ok) {
        setError(null);
        after?.();
      } else setError(labels.errors[res?.error ?? "failed"]);
    });

  return (
    <li className="learning">
      {mode === "edit" ? (
        <form
          className="col"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            act(() => editLearningAction(l.id, kind, text), () => setMode("view"));
          }}
        >
          <div className="field">
            <label htmlFor={`${id}-k`}>{labels.kind}</label>
            <select id={`${id}-k`} className="select" value={kind} onChange={(e) => setKind(e.target.value as Learning["kind"])}>
              {LEARNING_KINDS.map((k) => (
                <option key={k} value={k}>
                  {labels.kinds[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-t`}>{labels.text}</label>
            <textarea id={`${id}-t`} className="textarea" value={text} maxLength={1000} required rows={3} onChange={(e) => setText(e.target.value)} />
          </div>
          <div className="row-actions">
            <button type="submit" className="btn" disabled={pending} aria-busy={pending}>
              {labels.save}
            </button>
            <button
              type="button"
              className="btn ghost"
              disabled={pending}
              onClick={() => {
                setKind(l.kind);
                setText(l.text);
                setError(null);
                setMode("view");
              }}
            >
              {labels.cancel}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <span className="chip neutral">{labels.kinds[l.kind]}</span>
            {l.confirmed ? <span className="chip ok">{labels.confirmed}</span> : <span className="chip outline">{labels.unconfirmed}</span>}
            {l.suspect && <span className="chip danger">{labels.suspect}</span>}
          </div>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: "var(--ink)", overflowWrap: "anywhere" }}>{l.text}</p>
          <span className="mono muted" style={{ fontSize: 10 }}>
            {l.createdBy ? labels.by : ""}
            {l.evidenceRunId && (
              <>
                {l.createdBy ? " · " : ""}
                <a href={`/runs/${encodeURIComponent(l.evidenceRunId)}`}>{labels.evidence}</a>
              </>
            )}
          </span>
          {mode === "delete" ? (
            <div className="row-actions" role="group" aria-label={labels.deleteConfirm}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>{labels.deleteConfirm}</span>
              <button type="button" className="btn danger" disabled={pending} aria-busy={pending} onClick={() => act(() => deleteLearningAction(l.id))}>
                {labels.yesDelete}
              </button>
              <button type="button" className="btn ghost" disabled={pending} onClick={() => setMode("view")}>
                {labels.cancel}
              </button>
            </div>
          ) : (
            <div className="row-actions">
              {!l.confirmed && (
                <button type="button" className="btn" disabled={pending} aria-busy={pending} onClick={() => act(() => confirmLearningAction(l.id))}>
                  {labels.confirm}
                </button>
              )}
              <button type="button" className="btn ghost" disabled={pending} onClick={() => setMode("edit")}>
                {labels.edit}
              </button>
              <button type="button" className="btn ghost" disabled={pending} onClick={() => setMode("delete")}>
                {labels.delete}
              </button>
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mono" style={{ margin: 0, fontSize: 11, color: "var(--danger)" }}>
          {error}
        </p>
      )}
    </li>
  );
}
