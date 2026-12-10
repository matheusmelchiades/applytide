import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Pager, StageChip, Stars, withParams } from "@/components/ui/bits";
import { PageSkeleton } from "@/components/ui/skeleton";
import { listJobs, jobActivity, type JobSummary } from "@/lib/data/jobs";
import { paginate } from "@/lib/data/util";
import { isStage, STAGES, type Stage } from "@/lib/domain";
import { daysSince, fmtDate } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";
import { fmt, type Lang } from "@/lib/i18n/types";
import { PipelineFilters } from "./filters";

export const metadata: Metadata = { title: "Pipeline" };

const BOARD_LIMIT = 8;
const COLD: Stage[] = ["stale", "closed"];

export default function JobsPage({ searchParams }: PageProps<"/jobs">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Jobs searchParams={searchParams} />
    </Suspense>
  );
}

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

async function Jobs({ searchParams }: { searchParams: PageProps<"/jobs">["searchParams"] }) {
  const sp = await searchParams;
  const { uid } = await requireUser();
  const { lang, t } = await getDict();
  await io();
  const all = await listJobs(uid);

  const q = one(sp.q).slice(0, 100);
  const ch = one(sp.ch);
  const star = one(sp.star) === "1";
  const cold = one(sp.cold) === "1";
  const view = one(sp.view) === "list" ? "list" : "board";
  const stageParam = one(sp.stage);
  const visibleStages = STAGES.filter((s) => !(cold && COLD.includes(s)));
  const stage: Stage = isStage(stageParam) && visibleStages.includes(stageParam) ? stageParam : visibleStages[0];
  const pageNo = Number(one(sp.page) || 1);

  const needle = q.toLowerCase();
  const items = all.filter(
    (j) =>
      (!needle || `${j.title} ${j.company} ${j.site ?? ""}`.toLowerCase().includes(needle)) &&
      (!ch || j.channel === ch) &&
      (!star || (j.rating ?? 0) >= 4) &&
      (!cold || !COLD.includes(j.stage)),
  );
  const channels = [...new Set(all.map((j) => j.channel).filter((c): c is string => Boolean(c)))]
    .sort()
    .map((c) => ({ value: c, label: `${c} · ${all.filter((j) => j.channel === c).length}` }));

  const base = { q: q || null, ch: ch || null, star, cold };
  const href = (extra: Record<string, string | number | null>) => withParams("/jobs", { ...base, ...extra });
  // List view: every match. Board on narrow screens: one stage at a time.
  const listStage = view === "list" && isStage(stageParam) ? stageParam : null;
  const listPage = paginate(listStage ? items.filter((j) => j.stage === listStage) : items, pageNo);
  const stageItems = items.filter((j) => j.stage === stage);
  const stagePage = paginate(stageItems, pageNo);

  return (
    <>
      <PageHeader label={t.pipeline.title} title={`${all.length} ${t.pipeline.applications}`}>
        <nav style={{ display: "flex", gap: 8 }} aria-label={t.pipeline.view}>
          <Link className="tab" href={href({})} aria-current={view === "board" ? "page" : undefined}>
            {t.pipeline.board}
          </Link>
          <Link className="tab" href={href({ view: "list" })} aria-current={view === "list" ? "page" : undefined}>
            {t.pipeline.list}
          </Link>
        </nav>
      </PageHeader>

      <PipelineFilters
        key={`${q}|${ch}|${star}|${cold}`}
        q={q}
        ch={ch}
        star={star}
        cold={cold}
        view={view}
        stage={view === "board" ? (stageParam ? stage : "") : listStage ?? ""}
        channels={channels}
        matchCount={items.length}
        t={{ ...t.pipeline, apply: t.actions.apply }}
      />

      {view === "list" ? (
        <div className="col">
          {listStage && (
            <div>
              <Link className="tab" href={href({ view: "list" })} aria-label={`${t.pipeline.stage}: ${t.stages[listStage]} ✕`}>
                {t.stages[listStage]} ✕
              </Link>
            </div>
          )}
          <Rows page={listPage} href={(p) => href({ view: "list", stage: listStage, page: p })} t={t} lang={lang} />
        </div>
      ) : (
        <>
          <div className="only-wide">
            <div className="board">
              {visibleStages.map((s) => {
                const list = items.filter((j) => j.stage === s);
                return (
                  <section key={s} className="board-col" aria-label={t.stages[s]}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "4px 4px 0" }}>
                      <h2>{t.stages[s]}</h2>
                      <span className="mono muted" style={{ fontSize: 11 }}>
                        {list.length}
                      </span>
                    </div>
                    <div className="muted" style={{ fontSize: 11, padding: "0 4px 2px", lineHeight: 1.45 }}>
                      {t.stageRules[s]}
                    </div>
                    {list.slice(0, BOARD_LIMIT).map((j) => (
                      <JobCard key={j.id} j={j} t={t} lang={lang} />
                    ))}
                    {list.length > BOARD_LIMIT && (
                      <Link className="tab" style={{ justifyContent: "center" }} href={href({ view: "list", stage: s })}>
                        {fmt(t.pipeline.seeAll, { n: list.length })}
                      </Link>
                    )}
                    {!list.length && (
                      <div className="muted" style={{ fontSize: 11.5, padding: "8px 4px" }}>
                        {t.pipeline.nothing}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
          <div className="only-narrow col">
            <nav className="tabs" aria-label={t.pipeline.stage}>
              {visibleStages.map((s) => (
                <Link key={s} className="tab" href={href({ stage: s })} aria-current={s === stage ? "page" : undefined} scroll={false}>
                  {t.stages[s]} · {items.filter((j) => j.stage === s).length}
                </Link>
              ))}
            </nav>
            <div className="muted" style={{ fontSize: 12 }}>
              {t.stageRules[stage]}
            </div>
            <Rows page={stagePage} href={(p) => href({ stage, page: p })} t={t} lang={lang} />
          </div>
        </>
      )}
    </>
  );
}

function age(j: JobSummary, t: Dict): string {
  const d = daysSince(new Date(jobActivity(j) || Date.now()).toISOString());
  return !d ? t.time.today : fmt(t.time.days, { n: d });
}

function JobCard({ j, t, lang }: { j: JobSummary; t: Dict; lang: Lang }) {
  return (
    <Link className="jcard" href={`/jobs/${j.id}`}>
      <span style={{ fontSize: 12.5, fontWeight: 500, color: "var(--ink)", lineHeight: 1.35 }}>
        {j.title} <Stars rating={j.rating && j.rating >= 4 ? j.rating : null} />
      </span>
      <span className="mono muted" style={{ fontSize: 10 }}>
        {j.company}
        {j.channel ? ` · ${j.channel}` : ""}
      </span>
      <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11 }}>
        <span style={{ color: "var(--accent)" }}>{t.job.next[j.stage][0]}</span>
        <span className="mono muted" style={{ fontSize: 10 }} title={fmtDate(j.updatedAt ?? j.createdAt, lang)}>
          {age(j, t)}
        </span>
      </span>
    </Link>
  );
}

function Rows({ page, href, t, lang }: { page: ReturnType<typeof paginate<JobSummary>>; href: (p: number) => string; t: Dict; lang: Lang }) {
  return (
    <div className="jrows">
      {page.items.map((j) => (
        <Link key={j.id} className="jrow" href={`/jobs/${j.id}`}>
          <span style={{ minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--ink)" }}>
              {j.title} <Stars rating={j.rating && j.rating >= 4 ? j.rating : null} />
            </span>
            <span className="mono muted" style={{ display: "block", fontSize: 10, marginTop: 3 }}>
              {j.company}
              {j.channel ? ` · ${j.channel}` : ""} · {fmtDate(j.appliedAt ?? j.createdAt, lang)}
            </span>
          </span>
          <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
            <StageChip stage={j.stage} t={t} />
            <span className="mono muted hide-xs" style={{ fontSize: 10 }}>
              {age(j, t)}
            </span>
          </span>
        </Link>
      ))}
      {!page.items.length && (
        <div className="muted" style={{ padding: 16, fontSize: 12.5 }}>
          {t.pipeline.noMatch}
        </div>
      )}
      <Pager {...page} href={href} t={t} />
    </div>
  );
}

