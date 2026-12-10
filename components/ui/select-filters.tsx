"use client";

import Form from "next/form";

type Select = { name: string; label: string; value: string; options: { value: string; label: string }[] };

/** GET form of selects that submits on change (and with a button when JS is off). */
export function SelectFilters({ action, hidden, selects, apply }: { action: string; hidden: Record<string, string>; selects: Select[]; apply: string }) {
  return (
    <Form action={action} scroll={false} replace className="filters" style={{ marginLeft: "auto" }}>
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      {selects.map((s) => (
        <label key={s.name}>
          <span className="sr-only">{s.label}</span>
          <select className="select" name={s.name} defaultValue={s.value} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
            {s.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <noscript>
        <button type="submit" className="go">
          {apply}
        </button>
      </noscript>
    </Form>
  );
}
