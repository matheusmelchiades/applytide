"use client";

import { useId, useState, useTransition } from "react";
import type { ActionResult } from "@/lib/actions/jobs";
import { confirmAnswerAction, editAnswerAction } from "@/lib/actions/profile";

export type AnswerView = { id: string; question: string; answer: string; confirmed: boolean; meta: string };

type Labels = {
  question: string;
  answer: string;
  confirmed: string;
  unconfirmed: string;
  confirm: string;
  edit: string;
  save: string;
  cancel: string;
  errors: { invalid: string; notFound: string; failed: string };
};

export function AnswerItem({ a, labels }: { a: AnswerView; labels: Labels }) {
  const [editing, setEditing] = useState(false);
  const [question, setQuestion] = useState(a.question);
  const [answer, setAnswer] = useState(a.answer);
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
      {editing ? (
        <form
          className="col"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            act(() => editAnswerAction(a.id, question, answer), () => setEditing(false));
          }}
        >
          <div className="field">
            <label htmlFor={`${id}-q`}>{labels.question}</label>
            <input id={`${id}-q`} className="input" value={question} maxLength={2000} required onChange={(e) => setQuestion(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-a`}>{labels.answer}</label>
            <textarea id={`${id}-a`} className="textarea" value={answer} maxLength={10000} required rows={4} onChange={(e) => setAnswer(e.target.value)} />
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
                setQuestion(a.question);
                setAnswer(a.answer);
                setError(null);
                setEditing(false);
              }}
            >
              {labels.cancel}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            {a.confirmed ? <span className="chip ok">{labels.confirmed}</span> : <span className="chip">{labels.unconfirmed}</span>}
            {a.meta && (
              <span className="mono muted" style={{ fontSize: 10 }}>
                {a.meta}
              </span>
            )}
          </div>
          <p style={{ margin: 0, fontSize: 12.5, color: "var(--ink-muted)", lineHeight: 1.5, overflowWrap: "anywhere" }}>{a.question}</p>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: "var(--ink)", overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{a.answer}</p>
          <div className="row-actions">
            {!a.confirmed && (
              <button type="button" className="btn" disabled={pending} aria-busy={pending} onClick={() => act(() => confirmAnswerAction(a.id))}>
                {labels.confirm}
              </button>
            )}
            <button type="button" className="btn ghost" disabled={pending} onClick={() => setEditing(true)}>
              {labels.edit}
            </button>
          </div>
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
