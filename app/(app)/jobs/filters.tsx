"use client";

import Form from "next/form";
import { useRef } from "react";

type Props = {
  q: string;
  ch: string;
  star: boolean;
  cold: boolean;
  view: string;
  stage: string;
  channels: { value: string; label: string }[];
  matchCount: number;
  t: {
    search: string;
    placeholder: string;
    source: string;
    allSources: string;
    onlyStar: string;
    hideCold: string;
    results: string;
    apply: string;
  };
};

/** GET form: works without JS; with JS it submits as you type or toggle. */
export function PipelineFilters({ q, ch, star, cold, view, stage, channels, matchCount, t }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const submit = () => form.current?.requestSubmit();
  const submitSoon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(submit, 350);
  };

  return (
    <Form ref={form} action="/jobs" scroll={false} replace className="filters" role="search">
      {view !== "board" && <input type="hidden" name="view" value={view} />}
      {stage && <input type="hidden" name="stage" value={stage} />}
      <label className="grow">
        <span className="sr-only">{t.search}</span>
        <input className="input" type="search" name="q" defaultValue={q} placeholder={t.placeholder} onChange={submitSoon} autoComplete="off" />
      </label>
      <label>
        <span className="sr-only">{t.source}</span>
        <select className="select" name="ch" defaultValue={ch} onChange={submit}>
          <option value="">{t.allSources}</option>
          {channels.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" name="star" value="1" defaultChecked={star} onChange={submit} />
        {t.onlyStar}
      </label>
      <label className="check">
        <input type="checkbox" name="cold" value="1" defaultChecked={cold} onChange={submit} />
        {t.hideCold}
      </label>
      <noscript>
        <button type="submit" className="go">
          {t.apply}
        </button>
      </noscript>
      <span className="mono muted count" aria-live="polite">
        {matchCount} {t.results}
      </span>
    </Form>
  );
}
