import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DoneButton } from "@/components/ui/done-button";
import { Empty, ExternalLink, ResultChip, StageChip, Stars } from "@/components/ui/bits";
import { actorLabel, eventTitle } from "@/components/ui/labels";
import { PageSkeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { answersUsedOn } from "@/lib/data/answers";
import { jobBlockers, type Blocker } from "@/lib/data/blockers";
import { jobEvents } from "@/lib/data/events";
import { getJob } from "@/lib/data/jobs";
import { USER_ACTOR } from "@/lib/domain";
import { jobRuns } from "@/lib/data/runs";
import { daysSince, fmtDate, fmtDateTime, fmtDueDate } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";
import { fmt, type Lang } from "@/lib/i18n/types";
import { StageForm } from "./stage-form";

export const metadata: Metadata = { title: "Application" };

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <JobDetail params={params} />
    </Suspense>
  );
}

async function JobDetail({ params }: { params: PageProps<"/jobs/[id]">["params"] }) {
  const { id } = await params;
  const { uid } = await requireUser();
  const { lang, t } = await getDict();
  await io();
  const job = await getJob(uid, id);
  if (!job) notFound();
  const [events, blockers, answers, runs] = await Promise.all([jobEvents(uid, id), jobBlockers(uid, id), answersUsedOn(uid, id), jobRuns(uid, id)]);

  const open = blockers.filter((b) => b.status === "open");
  const first = open[0];
  const [nextTitle, nextTextTemplate] = t.job.next[job.stage];
  const sentDays = daysSince(job.appliedAt) ?? 0;

  const facts: [string, React.ReactNode][] = [
    [t.job.source, job.channel ?? "—"],
    [t.job.region, job.region ?? "—"],
    [t.job.salary, job.salary ?? "—"],
    [t.job.rating, job.rating ? <Stars rating={job.rating} /> : "—"],
    [t.job.added, fmtDate(job.createdAt, lang)],
    [t.job.updated, fmtDate(job.updatedAt, lang)],
  ];

  return (
    <>
      <div>
        <Link href="/jobs" className="go" style={{ color: "var(--ink-muted)" }}>
          ← {t.job.back}
        </Link>
      </div>

      <header className="col" style={{ gap: 10 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          <StageChip stage={job.stage} t={t} />
          <Stars rating={job.rating} />
        </div>
        <h1 className="h1" style={{ margin: 0, lineHeight: 1.1 }}>
          {job.title}
        </h1>
        <div style={{ fontSize: 14, color: "var(--ink)", fontWeight: 500 }}>{job.company}</div>
        <div className="mono muted" style={{ fontSize: 10.5, lineHeight: 1.6 }}>
          {[job.region, job.channel].filter(Boolean).join(" · ")}
          {job.region || job.channel ? " · " : ""}
          {job.appliedAt ? `${t.job.applied} ${fmtDate(job.appliedAt, lang)}` : t.job.notApplied}
        </div>
      </header>

      <div className="grid">
        <div className="col" style={{ gap: 16 }}>
          <section className={first ? "card dark" : "card"} style={{ gap: 10 }} aria-labelledby="next-step">
            <h2 id="next-step" className="lbl" style={{ margin: 0, color: first ? "var(--accent-bright)" : "var(--ink-muted)" }}>
              {t.job.nextStep}
            </h2>
            <div className="display" style={{ fontSize: 17, lineHeight: 1.3, color: first ? "var(--on-panel)" : "var(--ink)", overflowWrap: "anywhere" }}>
              {first ? first.what : nextTitle}
            </div>
            <div style={{ fontSize: 12.5, lineHeight: 1.5, color: first ? "var(--on-panel-muted)" : "var(--ink-muted)" }}>
              {first ? blockerWhen(first, t, lang) : fmt(nextTextTemplate, { n: sentDays })}
            </div>
            {first && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                {first.link && (
                  <ExternalLink href={first.link} className="go on-dark">
                    {t.actions.openLink}
                  </ExternalLink>
                )}
                <DoneButton id={first.id} label={t.actions.done} errorText={t.actions.failed} dark />
              </div>
            )}
          </section>

          <Tabs
            label={t.job.sections}
            tabs={[
              { id: "timeline", label: `${t.job.timeline} · ${events.length}`, content: <Timeline events={events} t={t} lang={lang} /> },
              { id: "blockers", label: `${t.job.blockers} · ${open.length}`, content: <Blockers list={blockers} t={t} lang={lang} /> },
              {
                id: "answers",
                label: `${t.job.answers} · ${answers.length}`,
                content: answers.length ? (
                  <div className="col" style={{ gap: 12 }}>
                    <div className="jrows">
                      {answers.map((a) => (
                        <div key={a.id} style={{ padding: "12px 14px", borderBottom: "1px solid var(--line-soft)", display: "flex", flexDirection: "column", gap: 4 }}>
                          <span className="muted" style={{ fontSize: 12 }}>
                            {a.question}
                          </span>
                          <span style={{ fontSize: 13.5, color: "var(--ink)", fontWeight: 500, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{a.answer}</span>
                          <span className="mono" style={{ fontSize: 10, color: a.confirmed ? "var(--ok)" : "var(--accent)" }}>
                            {a.confirmed ? t.job.confirmed : t.job.unconfirmed} · {fmt(t.job.usedTimes, { n: a.usedCount })}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="muted" style={{ fontSize: 11.5, margin: 0, lineHeight: 1.5 }}>
                      {t.job.answersHint}
                    </p>
                  </div>
                ) : (
                  <Empty>{t.job.noAnswers}</Empty>
                ),
              },
              {
                id: "runs",
                label: `${t.job.runs} · ${runs.length}`,
                content: runs.length ? (
                  <div className="jrows">
                    {runs.map((r) => (
                      <Link key={r.id} href={`/runs/${r.id}`} className="jrow">
                        <span style={{ minWidth: 0 }}>
                          <span style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--ink)" }}>
                            {r.kind}
                            {r.site ? ` · ${r.site}` : ""}
                          </span>
                          <span className="mono muted" style={{ display: "block", fontSize: 10, marginTop: 3 }}>
                            {fmtDateTime(r.startedAt, lang)} · {r.agent ?? "—"}
                          </span>
                          {r.summary && (
                            <span className="muted" style={{ display: "block", fontSize: 12, marginTop: 4 }}>
                              {r.summary}
                            </span>
                          )}
                        </span>
                        <ResultChip result={r.result} t={t} />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <Empty>{t.job.noRuns}</Empty>
                ),
              },
            ]}
          />
        </div>

        <aside className="col" style={{ gap: 12 }}>
          <div className="card" style={{ gap: 8 }}>
            <h2 className="lbl muted" style={{ margin: 0 }}>
              {t.job.about}
            </h2>
            <dl style={{ margin: 0 }}>
              {facts.map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "6px 0", borderBottom: "1px solid var(--line-soft)", fontSize: 12.5 }}>
                  <dt className="muted">{k}</dt>
                  <dd style={{ margin: 0, color: "var(--ink)", textAlign: "right", overflowWrap: "anywhere" }}>{v}</dd>
                </div>
              ))}
            </dl>
            {job.url && <ExternalLink href={job.url}>{t.job.openPosting}</ExternalLink>}
          </div>
          {job.weakPoints.length > 0 && (
            <div className="card" style={{ background: "var(--accent-soft)", borderColor: "var(--accent-soft)", gap: 6 }}>
              <h2 className="lbl" style={{ margin: 0, color: "var(--on-accent-soft)" }}>
                {t.job.weak}
              </h2>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.5 }}>
                {job.weakPoints.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          {job.notes && (
            <div className="card" style={{ gap: 6 }}>
              <h2 className="lbl muted" style={{ margin: 0 }}>
                {t.job.notes}
              </h2>
              <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{job.notes}</p>
            </div>
          )}
          <StageForm
            jobId={job.id}
            stage={job.stage}
            stageNames={t.stages}
            t={t.job}
            msgs={{ saving: t.actions.saving, saved: t.actions.saved, invalid: t.actions.invalid, notFound: t.actions.notFound, failed: t.actions.failed }}
          />
          {job.site && (
            <Link href={`/sources/${encodeURIComponent(job.site)}`} className="go">
              {t.job.playbook}: {job.site}
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}

function blockerWhen(b: Blocker, t: Dict, lang: Lang): string {
  return b.dueDate ? fmt(t.time.by, { date: fmtDueDate(b.dueDate, lang) }) : fmt(t.time.since, { date: fmtDate(b.createdAt, lang) });
}

function Timeline({ events, t, lang }: { events: Awaited<ReturnType<typeof jobEvents>>; t: Dict; lang: Lang }) {
  if (!events.length) return <Empty>{t.job.noEvents}</Empty>;
  return (
    <ol className="timeline">
      {events.map((e, i) => {
        const last = i === events.length - 1;
        return (
          <li key={e.id} className={last ? "now" : undefined}>
            <span className="rail" aria-hidden="true">
              <span className="dot" />
              {!last && <span className="line" />}
            </span>
            <div style={{ paddingBottom: 16 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                <span className="t">{eventTitle(e, t)}</span>
                {e.actor && <span className={e.actor === USER_ACTOR ? "chip" : "chip outline"}>{actorLabel(e.actor, t)}</span>}
                <span className="mono muted" style={{ fontSize: 10.5 }}>
                  {fmtDateTime(e.at, lang)}
                </span>
              </div>
              {e.note && (
                <div className="muted" style={{ fontSize: 12, marginTop: 3, lineHeight: 1.5, overflowWrap: "anywhere" }}>
                  {e.note}
                </div>
              )}
              {e.runId && (
                <Link href={`/runs/${e.runId}`} className="mono" style={{ fontSize: 10.5 }}>
                  {t.actions.viewRun}
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Blockers({ list, t, lang }: { list: Blocker[]; t: Dict; lang: Lang }) {
  if (!list.length) return <Empty>{t.job.noBlockers}</Empty>;
  return (
    <div className="col" style={{ gap: 10 }}>
      {list.map((b) => (
        <article key={b.id} className="handoff" style={b.status === "done" ? { opacity: 0.75 } : undefined}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <span className={b.status === "done" ? "chip ok" : b.dueDate ? "chip dark" : "chip"}>
              {b.status === "done" ? t.actions.done : b.dueDate ? t.inbox.deadline : t.inbox.other}
            </span>
            <span className="mono when">{b.status === "done" ? fmt(t.job.doneBy, { who: actorLabel(b.doneBy, t) || "—" }) : blockerWhen(b, t, lang)}</span>
          </div>
          <h3 className="title" style={{ margin: 0, fontSize: 15 }}>
            {b.what}
          </h3>
          {b.status === "open" && (
            <div className="actions">
              {b.link && <ExternalLink href={b.link}>{t.actions.openLink}</ExternalLink>}
              {b.runId && (
                <Link className="go" href={`/runs/${b.runId}`}>
                  {t.actions.viewRun}
                </Link>
              )}
              <DoneButton id={b.id} label={t.actions.done} errorText={t.actions.failed} />
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
