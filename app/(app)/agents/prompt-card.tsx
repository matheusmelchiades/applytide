"use client";

import { useId, useState } from "react";
import { CopyButton } from "@/components/ui/copy-button";

export type PromptField = { key: string; label: string; ph: string; required: boolean; wrap?: string };
export type PromptDef = { id: string; title: string; template: string; fields: PromptField[] };

const fill = (template: string, vars: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");

/**
 * A ready-made prompt. Fields fill the text as you type; required ones show
 * as [label] until filled, and Copy refuses until they are.
 */
export function PromptCard({ p, t }: { p: PromptDef; t: { copy: string; copied: string; fillIn: string; and: string } }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const id = useId();
  const vars: Record<string, string> = {};
  for (const f of p.fields) {
    const v = (vals[f.key] ?? "").trim();
    vars[f.key] = v ? (f.wrap ? fill(f.wrap, { [f.key]: v }) : v) : f.required ? `[${f.label.toLowerCase()}]` : "";
  }
  const text = fill(p.template, vars);
  const missing = p.fields.filter((f) => f.required && !(vals[f.key] ?? "").trim()).map((f) => f.label.toLowerCase());

  return (
    <div className="prompt-card">
      <div className="prompt-head">
        <h3 className="display" style={{ margin: 0, fontSize: 15 }}>
          {p.title}
        </h3>
        <CopyButton
          text={text}
          t={t}
          onBeforeCopy={() => {
            setTried(true);
            return missing.length === 0;
          }}
        />
      </div>
      {p.fields.length > 0 && (
        <div className="col" style={{ gap: 8 }}>
          {p.fields.map((f) => {
            const bad = tried && f.required && !(vals[f.key] ?? "").trim();
            return (
              <div key={f.key} className="field">
                <label htmlFor={`${id}-${f.key}`}>{f.label}</label>
                <input
                  id={`${id}-${f.key}`}
                  className="input"
                  value={vals[f.key] ?? ""}
                  placeholder={f.ph}
                  maxLength={500}
                  aria-invalid={bad || undefined}
                  onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })}
                />
              </div>
            );
          })}
        </div>
      )}
      <div className="prompt-text">{text}</div>
      {tried && missing.length > 0 && (
        <p role="alert" className="form-err">
          {t.fillIn.replace("{fields}", missing.join(t.and))}
        </p>
      )}
    </div>
  );
}
