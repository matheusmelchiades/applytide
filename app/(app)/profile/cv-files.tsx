"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { removeCvFileAction } from "@/lib/actions/profile";

export type CvFileView = { id: string; name: string; note: string; size: string; uploaded: string };

type Labels = {
  files: string;
  filesHint: string;
  off: string;
  empty: string;
  file: string;
  name: string;
  note: string;
  upload: string;
  uploading: string;
  uploaded: string;
  download: string;
  remove: string;
  removeConfirm: string;
  cancel: string;
  failed: string;
};

/** CV files in private storage: list, download, upload a PDF, remove. */
export function CvFiles({ files, enabled, t }: { files: CvFileView[]; enabled: boolean; t: Labels }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ids = useId();

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/cvs", { method: "POST", body: new FormData(e.currentTarget) });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setStatus({ ok: false, text: body.error ?? t.failed });
        return;
      }
      formRef.current?.reset();
      setStatus({ ok: true, text: t.uploaded });
      router.refresh();
    } catch {
      setStatus({ ok: false, text: t.failed });
    } finally {
      setBusy(false);
    }
  }

  function remove(id: string) {
    start(async () => {
      const r = await removeCvFileAction(id);
      setConfirming(null);
      if (!r?.ok) setStatus({ ok: false, text: t.failed });
    });
  }

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="col" style={{ gap: 4 }}>
        <span className="lbl muted">{t.files}</span>
        <span className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
          {enabled ? t.filesHint : t.off}
        </span>
      </div>

      {files.length ? (
        <div className="two" style={{ gap: 12 }}>
          {files.map((f) => (
            <div key={f.id} className="cv-card">
              <span className="display" style={{ fontSize: 15, overflowWrap: "anywhere" }}>
                {f.name}
              </span>
              <span className="mono muted" style={{ fontSize: 11.5 }}>
                PDF · {f.size} · {f.uploaded}
              </span>
              {f.note && <span style={{ fontSize: 12, color: "var(--ink-muted)", lineHeight: 1.55 }}>{f.note}</span>}
              <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <a className="btn ghost" href={`/api/cvs/${f.id}`} target="_blank" rel="noopener">
                  {t.download}
                </a>
                {confirming === f.id ? (
                  <>
                    <button type="button" className="btn" disabled={pending} aria-busy={pending} onClick={() => remove(f.id)}>
                      {t.removeConfirm}
                    </button>
                    <button type="button" className="btn ghost" disabled={pending} onClick={() => setConfirming(null)}>
                      {t.cancel}
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn ghost" onClick={() => setConfirming(f.id)}>
                    {t.remove}
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <span className="muted" style={{ fontSize: 13 }}>
          {t.empty}
        </span>
      )}

      {enabled && (
        <form ref={formRef} onSubmit={upload} className="col" style={{ gap: 10 }}>
          <div className="field">
            <label htmlFor={`${ids}-file`}>{t.file}</label>
            <input id={`${ids}-file`} name="file" type="file" accept="application/pdf,.pdf" required className="input" />
          </div>
          <div className="two" style={{ gap: 10 }}>
            <div className="field">
              <label htmlFor={`${ids}-name`}>{t.name}</label>
              <input id={`${ids}-name`} name="name" className="input" maxLength={120} placeholder="CV – English" />
            </div>
            <div className="field">
              <label htmlFor={`${ids}-note`}>{t.note}</label>
              <input id={`${ids}-note`} name="note" className="input" maxLength={500} />
            </div>
          </div>
          <span className="row" style={{ gap: 10, alignItems: "center" }}>
            <button type="submit" className="btn" disabled={busy} aria-busy={busy}>
              {busy ? t.uploading : t.upload}
            </button>
            {status && (
              <span role="status" className="mono" style={{ fontSize: 12, color: status.ok ? "var(--ink-muted)" : "var(--danger)" }}>
                {status.text}
              </span>
            )}
          </span>
        </form>
      )}
    </div>
  );
}
