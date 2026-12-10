"use client";

import { useActionState, useId } from "react";
import { setStageAction, type ActionResult } from "@/lib/actions/jobs";
import { STAGES, type Stage } from "@/lib/domain";

type Props = {
  jobId: string;
  stage: Stage;
  stageNames: Record<Stage, string>;
  t: { changeStage: string; stage: string; note: string; saveStage: string };
  msgs: { saving: string; saved: string; invalid: string; notFound: string; failed: string };
};

export function StageForm({ jobId, stage, stageNames, t, msgs }: Props) {
  const id = useId();
  const [state, action, pending] = useActionState<ActionResult, FormData>(setStageAction, null);
  return (
    <form action={action} className="card" style={{ gap: 10 }}>
      <h2 className="lbl muted" style={{ margin: 0 }}>
        {t.changeStage}
      </h2>
      <input type="hidden" name="jobId" value={jobId} />
      <div className="field">
        <label htmlFor={`${id}-stage`}>{t.stage}</label>
        <select id={`${id}-stage`} className="select" name="stage" defaultValue={stage} key={stage}>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {stageNames[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${id}-note`}>{t.note}</label>
        <input id={`${id}-note`} className="input" name="note" maxLength={1000} autoComplete="off" />
      </div>
      <button type="submit" className="btn" disabled={pending}>
        {pending ? msgs.saving : t.saveStage}
      </button>
      <p role="status" className="mono" style={{ margin: 0, fontSize: 11, minHeight: 14, color: state && !state.ok ? "var(--danger)" : "var(--ink-muted)" }}>
        {state ? (state.ok ? msgs.saved : msgs[state.error]) : ""}
      </p>
    </form>
  );
}
