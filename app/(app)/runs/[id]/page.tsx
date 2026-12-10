import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DoneButton } from "@/components/ui/done-button";
import { CopyBox } from "@/components/ui/copy-box";
import { ExternalLink, ResultChip } from "@/components/ui/bits";
import { kindLabel } from "@/components/ui/labels";
import { PageSkeleton } from "@/components/ui/skeleton";
import { runBlockers } from "@/lib/data/blockers";
import { jobNames } from "@/lib/data/jobs";
import { getRun, runLogs, type RunLog, type RunSummary } from "@/lib/data/runs";
import { ms } from "@/lib/data/util";
import { fmtDateTime, fmtTime } from "@/lib/format";
import { requireUser } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Run" };

export default function RunPage({ params }: PageProps<"/runs/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RunDetail params={params} />
    </Suspense>
  );
}

/** run_id plus a 3-line summary, in English, to paste into Claude (which then calls run_get). */
function pasteText(run: RunSummary, logs: RunLog[], job?: { title: string; company: string }): string {
  const result = run.result === "ok" ? "Run OK" : run.result === "blocked" ? "Run blocked" : run.result === "error" ? "Run failed" : "Run not finished";
  const where = [run.site, job ? `${job.title} at ${job.company}` : null].filter(Boolean).join(", ");
  const idx = logs.findIndex((l) => l.level === "error" || l.level === "block");
  const key = idx >= 0 ? logs[idx] : logs[logs.length - 1];
  const keyIdx = idx >= 0 ? idx : logs.length - 1;
  const date = run.startedAt ? run.startedAt.slice(0, 16).replace("T", " ") + " UTC" : "unknown time";
  return [
    `run_id: ${run.id}`,
    `${result}: ${run.kind}${where ? ` (${where})` : ""}, ${date}, agent ${run.agent ?? "unknown"}`,
    key ? `Step ${keyIdx + 1} [${key.level}] ${key.step}: ${key.message}` : "No steps logged.",
    `Summary: ${(run.summary ?? "none").replace(/[.\s]+$/, "")}. Use run_get to see the trace and the screenshot.`,
  ].join("\n");
}

function duration(run: RunSummary): string {
  if (!run.startedAt || !run.finishedAt) return "—";
  const s = Math.max(0, Math.round((ms(run.finishedAt) - ms(run.startedAt)) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

async function RunDetail({ params }: { params: PageProps<"/runs/[id]">["params"] }) {
  const { id } = await params;
  const { uid } = await requireUser();
  const { lang, t } = await getDict();
  await io();
  const run = await getRun(uid, id);
  if (!run) notFound();
  const [logs, blockers, names] = await Promise.all([runLogs(uid, id), runBlockers(uid, id), jobNames(uid, [run.jobId])]);
  const job = run.jobId ? names.get(run.jobId) : undefined;
  const openBlockers = blockers.filter((b) => b.status === "open");

  const meta: [string, string][] = [
    [t.runs.agent, run.agent ?? "—"],
    [t.runs.skill, run.skillVersion ?? "—"],
    [t.runs.started, fmtDateTime(run.startedAt, lang)],
    [t.runs.finished, run.finishedAt ? fmtDateTime(run.finishedAt, lang) : t.runs.notFinished],
    [t.runs.duration, duration(run)],
  ];

  return (
    <>
      <div>
        <Link href="/runs" className="go" style={{ color: "var(--ink-muted)" }}>
          ← {t.runs.back}
        </Link>
      </div>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <div className="mono muted" style={{ fontSize: 10.5 }}>
            {[kindLabel(run.kind, t), run.site, fmtDateTime(run.startedAt, lang)].filter(Boolean).join(" · ")}
          </div>
          <h1 className="h1" style={{ marginTop: 6, lineHeight: 1.15 }}>
            {job ? `${job.title} · ${job.company}` : `${kindLabel(run.kind, t)}${run.site ? ` · ${run.site}` : ""}`}
          </h1>
          {run.summary && <p className="lead">{run.summary}</p>}
        </div>
        <ResultChip result={run.result} t={t} />
      </header>

      <div className="grid">
        <div className="col" style={{ gap: 18 }}>
          <section className="col" style={{ gap: 10 }} aria-labelledby="steps">
            <h2 id="steps" className="lbl muted" style={{ margin: 0 }}>
              {t.runs.steps} · {logs.length}
            </h2>
            {logs.length ? (
              <ol className="steps">
                {logs.map((l, i) => (
                  <li key={l.id} className={l.level === "error" ? "error" : undefined}>
                    <span className="mono muted" style={{ fontSize: 10 }}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className={`mono lv-${l.level}`} style={{ fontSize: 10, justifySelf: "start" }}>
                      {t.levels[l.level]}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, color: "var(--ink)", lineHeight: 1.5, overflowWrap: "anywhere" }}>{l.message}</div>
                      <div className="mono muted" style={{ fontSize: 10, marginTop: 2 }}>
                        {l.step} · {fmtTime(l.at, lang)}
                      </div>
                      {l.data && (
                        <details>
                          <summary>{t.runs.data}</summary>
                          <pre>{l.data}</pre>
                        </details>
                      )}
                      {l.screenshotUrl && (
                        <ExternalLink href={l.screenshotUrl} className="mono">
                          {t.runs.screenshot}
                        </ExternalLink>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="empty">{t.runs.noSteps}</div>
            )}
          </section>

          <CopyBox title={t.runs.forAgent} text={pasteText(run, logs, job)} t={t.runs} />
        </div>

        <aside className="col" style={{ gap: 12 }}>
          <div className="card" style={{ gap: 8 }}>
            <h2 className="lbl muted" style={{ margin: 0 }}>
              {t.runs.meta}
            </h2>
            <dl style={{ margin: 0 }}>
              {meta.map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "6px 0", borderBottom: "1px solid var(--line-soft)", fontSize: 12.5 }}>
                  <dt className="muted">{k}</dt>
                  <dd style={{ margin: 0, color: "var(--ink)", textAlign: "right", overflowWrap: "anywhere" }}>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mono muted" style={{ fontSize: 10, overflowWrap: "anywhere" }}>
              run_id {run.id}
            </div>
          </div>
          {openBlockers.length > 0 && (
            <div className="card" style={{ gap: 10 }}>
              <h2 className="lbl muted" style={{ margin: 0 }}>
                {t.runs.blockers}
              </h2>
              {openBlockers.map((b) => (
                <div key={b.id} className="col" style={{ gap: 8, paddingBottom: 8, borderBottom: "1px solid var(--line-soft)" }}>
                  <span style={{ fontSize: 13, color: "var(--ink)", fontWeight: 500 }}>{b.what}</span>
                  <span className="actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {b.link && <ExternalLink href={b.link}>{t.actions.openLink}</ExternalLink>}
                    <DoneButton id={b.id} label={t.actions.done} errorText={t.actions.failed} />
                  </span>
                </div>
              ))}
            </div>
          )}
          {run.site && (
            <Link href={`/sources/${encodeURIComponent(run.site)}`} className="go">
              {t.runs.playbook}: {run.site}
            </Link>
          )}
          {run.jobId && (
            <Link href={`/jobs/${run.jobId}`} className="go">
              {t.runs.viewJob}
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
