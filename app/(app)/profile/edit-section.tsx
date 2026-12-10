"use client";

import { useActionState, useState, type ReactNode } from "react";
import type { ActionResult } from "@/lib/actions/jobs";
import { saveProfileSectionAction } from "@/lib/actions/profile";

type Labels = { edit: string; save: string; saving: string; cancel: string; invalid: string; notFound: string; failed: string; saved: string };

/**
 * One Profile section: the read view, and an Edit button that swaps it for
 * a form. The form's inputs come from the server page; saving merges only
 * this section into profile/main.
 */
export function EditSection({ section, title, view, form, t }: { section: string; title: string; view: ReactNode; form: ReactNode; t: Labels }) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [state, action, pending] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await saveProfileSectionAction(prev, fd);
    if (res?.ok) {
      setEditing(false);
      setSaved(true);
    }
    return res;
  }, null);

  return (
    <div className="col" style={{ gap: 8 }}>
      {editing ? (
        <form action={action} className="col" style={{ gap: 12 }}>
          <input type="hidden" name="section" value={section} />
          {form}
          <div className="row-actions">
            <button type="submit" className="btn" disabled={pending} aria-busy={pending}>
              {pending ? t.saving : t.save}
            </button>
            <button type="button" className="btn ghost" disabled={pending} onClick={() => setEditing(false)}>
              {t.cancel}
            </button>
          </div>
          {state && !state.ok && (
            <p role="alert" className="mono" style={{ margin: 0, fontSize: 11, color: "var(--danger)" }}>
              {t[state.error]}
            </p>
          )}
        </form>
      ) : (
        <>
          {view}
          <div className="row-actions">
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setSaved(false);
                setEditing(true);
              }}
              aria-label={`${t.edit}: ${title}`}
            >
              {t.edit}
            </button>
            <span role="status" className="mono muted" style={{ fontSize: 11 }}>
              {saved ? t.saved : ""}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
