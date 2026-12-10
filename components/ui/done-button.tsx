"use client";

import { useState, useTransition } from "react";
import { blockerDoneAction } from "@/lib/actions/jobs";

export function DoneButton({ id, label, errorText, dark = false }: { id: string; label: string; errorText: string; dark?: boolean }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        className={dark ? "go on-dark" : "go"}
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          start(async () => {
            const res = await blockerDoneAction(id);
            setFailed(!res?.ok);
          })
        }
      >
        {pending ? "…" : label}
      </button>
      {failed && (
        <span role="alert" className="mono" style={{ fontSize: 10.5, color: dark ? "#F6C79B" : "var(--danger)" }}>
          {errorText}
        </span>
      )}
    </>
  );
}
