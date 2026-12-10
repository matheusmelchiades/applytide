import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { DoneButton } from "@/components/ui/done-button";
import { Empty, ExternalLink, PageHeader, Pager, ResultChip, Section, withParams } from "@/components/ui/bits";
import { eventTitle, actorLabel } from "@/components/ui/labels";
import { PageSkeleton } from "@/components/ui/skeleton";
import { openBlockers, type Blocker } from "@/lib/data/blockers";
import { recentEvents, type JobEvent } from "@/lib/data/events";
import { jobNames } from "@/lib/data/jobs";
import { runsNeedingLook } from "@/lib/data/runs";
import { getWorkspace } from "@/lib/data/users";
import { paginate } from "@/lib/data/util";
import { daysUntil, fmtDate, fmtDueDate, fmtLongDate } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";
import { fmt, type Lang } from "@/lib/i18n/types";

export default function InboxPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Inbox searchParams={searchParams} />
    </Suspense>
  );
}

type Filter = "all" | "deadline" | "other";

async function Inbox({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const sp = await searchParams;
  const filter: Filter = sp.f === "deadline" || sp.f === "other" ? sp.f : "all";
  const pageNo = Number(sp.page ?? 1);
  const { uid } = await requireUser();
  const { lang, t } = await getDict();
  await io(); // dates below depend on the current time

  const [blockers, runs, events, workspace] = await Promise.all([openBlockers(uid), runsNeedingLook(uid), recentEvents(uid, 8), getWorkspace(uid)]);
  const names = await jobNames(uid, [...blockers.map((b) => b.jobId), ...runs.map((r) => r.jobId), ...events.map((e) => e.jobId)]);

  const withDue = blockers.filter((b) => b.dueDate);
  const without = blockers.filter((b) => !b.dueDate);
  const shown = filter === "deadline" ? withDue : filter === "other" ? without : blockers;
  const page = paginate(shown, pageNo, 20);
  const hotId = withDue[0]?.id;

  const headline = blockers.length
    ? withDue.length
      ? fmt(t.inbox.headlineDeadline, { n: blockers.length, d: withDue.length })
      : fmt(t.inbox.headline, { n: blockers.length })
    : t.inbox.headlineNone;

  const tabs: [Filter, string, number][] = [
    ["all", t.inbox.all, blockers.length],
    ["deadline", t.inbox.deadline, withDue.length],
    ["other", t.inbox.other, without.length],
  ];
  const groups = [
    { key: "deadline", title: t.inbox.groupDeadline, items: page.items.filter((b) => b.dueDate) },
    { key: "other", title: t.inbox.groupOther, items: page.items.filter((b) => !b.dueDate) },
  ].filter((g) => g.items.length);

  return (
    <>
      <PageHeader label={fmtLongDate(new Date(), lang)} title={headline} lead={t.inbox.lead} />
      {(!workspace.hasProfile || workspace.agents === 0) && (
        <div className="notice" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
          <span>{t.inbox.setup}</span>
          <Link href="/welcome" className="go">
            {t.inbox.setupLink} →
          </Link>
        </div>
      )}
      <div className="grid">
        <section className="col" aria-label={t.inbox.title}>
          <nav className="tabs" aria-label={t.inbox.filter}>
            {tabs.map(([id, label, n]) => (
              <Link key={id} className="tab" href={withParams("/", { f: id === "all" ? null : id })} aria-current={filter === id ? "page" : undefined} scroll={false}>
                {label} · {n}
              </Link>
            ))}
          </nav>
          {groups.map((g) => (
            <Section key={g.key} title={g.title} count={g.items.length}>
              {g.items.map((b) => (
                <HandoffCard key={b.id} b={b} hot={b.id === hotId} job={b.jobId ? names.get(b.jobId) : undefined} t={t} lang={lang} />
              ))}
            </Section>
          ))}
          {!groups.length && <Empty>{t.inbox.empty}</Empty>}
          <Pager {...page} href={(p) => withParams("/", { f: filter === "all" ? null : filter, page: p })} t={t} />
        </section>

        <aside className="col" style={{ gap: 16 }}>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <h2 className="lbl muted" style={{ margin: 0 }}>
                {t.inbox.runsTitle}
              </h2>
              <Link href="/runs" className="mono" style={{ fontSize: 10.5 }}>
                {t.inbox.allRuns}
              </Link>
            </div>
            {runs.length ? (
              <div className="feed">
                {runs.map((r) => {
                  const job = r.jobId ? names.get(r.jobId) : undefined;
                  return (
                    <Link key={r.id} href={`/runs/${r.id}`}>
                      <span className="d">{fmtDate(r.finishedAt ?? r.startedAt, lang)}</span>
                      <span>
                        <span className="t">
                          <ResultChip result={r.result} t={t} /> {r.kind}
                          {r.site ? ` · ${r.site}` : ""}
                        </span>
                        <span className="s">{job ? `${job.title} · ${job.company}` : r.summary ?? r.agent ?? ""}</span>
                        {job && r.summary && <span className="s">{r.summary}</span>}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                {t.inbox.runsEmpty}
              </p>
            )}
          </div>

          <div className="card">
            <h2 className="lbl muted" style={{ margin: 0 }}>
              {t.inbox.eventsTitle}
            </h2>
            {events.length ? (
              <div className="feed">
                {events.map((e) => (
                  <EventRow key={e.id} e={e} job={e.jobId ? names.get(e.jobId) : undefined} t={t} lang={lang} />
                ))}
              </div>
            ) : (
              <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                {t.inbox.eventsEmpty}
              </p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

function EventRow({ e, job, t, lang }: { e: JobEvent; job?: { title: string; company: string }; t: Dict; lang: Lang }) {
  const body = (
    <>
      <span className="d">{fmtDate(e.at, lang)}</span>
      <span>
        <span className="t">{job ? `${job.company} · ${job.title}` : eventTitle(e, t)}</span>
        <span className="s">
          {eventTitle(e, t)}
          {e.actor ? ` · ${actorLabel(e.actor, t)}` : ""}
          {e.note ? ` — ${e.note}` : ""}
        </span>
      </span>
    </>
  );
  return e.jobId ? <Link href={`/jobs/${e.jobId}`}>{body}</Link> : <div className="item">{body}</div>;
}

function whenLabel(b: Blocker, t: Dict, lang: Lang): { text: string; due: boolean } {
  if (b.dueDate) {
    const left = daysUntil(b.dueDate);
    if (left !== null && left < 0) return { text: fmt(t.time.overdue, { date: fmtDueDate(b.dueDate, lang) }), due: true };
    if (left === 0) return { text: t.time.dueToday, due: true };
    return { text: fmt(t.time.by, { date: fmtDueDate(b.dueDate, lang) }), due: true };
  }
  return { text: fmt(t.time.since, { date: fmtDate(b.createdAt, lang) }), due: false };
}

function HandoffCard({ b, hot, job, t, lang }: { b: Blocker; hot: boolean; job?: { title: string; company: string }; t: Dict; lang: Lang }) {
  const when = whenLabel(b, t, lang);
  return (
    <article className={hot ? "handoff hot" : "handoff"}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
        <span className={hot ? "chip hot" : b.dueDate ? "chip dark" : "chip"}>{b.dueDate ? t.inbox.deadline : t.inbox.other}</span>
        <span className={when.due ? "mono when due" : "mono when"}>{when.text}</span>
      </div>
      <h3 className="title" style={{ margin: 0 }}>
        {b.what}
      </h3>
      {job && (
        <div className="why">
          {job.title} · {job.company}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 2 }}>
        <span className="mono src">{b.createdBy ? fmt(t.inbox.from, { agent: actorLabel(b.createdBy, t) }) : ""}</span>
        <span className="actions">
          {b.jobId && (
            <Link className={hot ? "go on-dark" : "go"} href={`/jobs/${b.jobId}`}>
              {t.inbox.openJob}
            </Link>
          )}
          {b.link && (
            <ExternalLink href={b.link} className={hot ? "go on-dark" : "go"}>
              {t.actions.openLink}
            </ExternalLink>
          )}
          {!b.jobId && b.runId && (
            <Link className={hot ? "go on-dark" : "go"} href={`/runs/${b.runId}`}>
              {t.actions.viewRun}
            </Link>
          )}
          <DoneButton id={b.id} label={t.actions.done} errorText={t.actions.failed} dark={hot} />
        </span>
      </div>
    </article>
  );
}
