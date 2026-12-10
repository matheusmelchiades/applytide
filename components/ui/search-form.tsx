"use client";

import Form from "next/form";
import { useRef } from "react";

/** One search box as a GET form; submits while typing when JS is on. */
export function SearchForm({ action, value, label, placeholder, hidden = {} }: { action: string; value: string; label: string; placeholder: string; hidden?: Record<string, string> }) {
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <Form ref={form} action={action} replace scroll={false} role="search" style={{ display: "flex" }}>
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <label style={{ display: "flex", width: "100%" }}>
        <span className="sr-only">{label}</span>
        <input
          className="input"
          type="search"
          name="q"
          defaultValue={value}
          placeholder={placeholder}
          autoComplete="off"
          onChange={() => {
            clearTimeout(timer.current);
            timer.current = setTimeout(() => form.current?.requestSubmit(), 350);
          }}
        />
      </label>
    </Form>
  );
}
