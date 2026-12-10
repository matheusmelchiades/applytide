import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Pager, ResultChip, withParams } from "@/components/ui/bits";
import { SelectFilters } from "@/components/ui/select-filters";
import { kindLabel } from "@/components/ui/labels";
import { PageSkeleton } from "@/components/ui/skeleton";
import { jobNames } from "@/lib/data/jobs";
import { listRuns, RUNS_CAP, type RunSummary } from "@/lib/data/runs";
import { paginate } from "@/lib/data/util";
import { RUN_KINDS, RUN_RESULTS } from "@/lib/domain";
import { fmtDateTime } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/types";

export const metadata: Metadata = { title: "Runs" };

export default function RunsPage({ searchParams }: PageProps<"/runs">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Runs searchParams={searchParams} />
    </Suspense>
  );
}

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

async function Runs({ searchParams }: { searchParams: PageProps<"/runs">["searchParams"] }) {
  const sp = await searchParams;
  const { uid } = await requireUser();
  const { lang, t } = await getDict();
  await io();
  const all = await listRuns(uid);

  const result = (RUN_RESULTS as readonly string[]).includes(one(sp.result)) ? one(sp.result) : "";
  const kind = (RUN_KINDS as readonly string[]).includes(one(sp.kind)) ? one(sp.kind) : "";
  const agent = one(sp.agent).slice(0, 80);
  const aid = /^[a-f0-9]{8,64}$/.test(one(sp.aid)) ? one(sp.aid) : "";

  const list = all.filter(
    (r) =>
      (!result || r.result === result) &&
      (!kind || r.kind === kind) &&
      (!agent || r.agent === agent) &&
      (!aid || (r.agentId ?? "").startsWith(aid)),
  );
  const page = paginate(list, Number(one(sp.page) || 1));
  const names = await jobNames(uid, page.items.map((r) => r.jobId));
  const agents = [...new Set(all.map((r) => r.agent).filter((a): a is string => Boolean(a)))].sort();
  const count = (k: string) => all.filter((r) => r.result === k).length;
  const base = { kind: kind || null, agent: agent || null, aid: aid || null };

  const kpis = [
    { label: t.runs.total, n: all.length, cls: "kpi" },
    { label: t.results.ok, n: count("ok"), cls: "kpi" },
    { label: t.results.blocked, n: count("blocked"), cls: "kpi soft" },
    { label: t.results.error, n: count("error"), cls: "kpi dark" },
  ];

  return (
    <>
      <PageHeader label={t.runs.label} title={t.runs.title} lead={t.runs.lead} />
      <div className="kpis">
        {kpis.map((k) => (
          <div key={k.label} className={k.cls}>
            <div className="lbl">{k.label}</div>
            <div className="n">{k.n}</div>
          </div>
        ))}
      </div>

      <div className="filters">
        <nav className="tabs" style={{ margin: 0, padding: 0 }} aria-label={t.runs.filterResult}>
          {(["", ...RUN_RESULTS] as const).map((r) => (
            <Link key={r || "all"} className="tab" href={withParams("/runs", { ...base, result: r || null })} aria-current={result === r ? "page" : undefined} scroll={false}>
              {r ? t.results[r] : t.runs.all}
            </Link>
          ))}
        </nav>
        {aid && (
          <Link className="tab" href={withParams("/runs", { result: result || null, kind: kind || null })}>
            {fmt(t.runs.agentFilter, { id: aid.slice(0, 8) })} ✕
          </Link>
        )}
        <SelectFilters
          key={`${kind}|${agent}`}
          action="/runs"
          hidden={{ result, aid }}
          apply={t.actions.apply}
          selects={[
            { name: "kind", label: t.runs.type, value: kind, options: [{ value: "", label: t.runs.allTypes }, ...RUN_KINDS.map((k) => ({ value: k, label: t.kinds[k] }))] },
            { name: "agent", label: t.runs.agent, value: agent, options: [{ value: "", label: t.runs.allAgents }, ...agents.map((a) => ({ value: a, label: a }))] },
          ]}
        />
      </div>

      <div className="jrows">
        {page.items.map((r) => (
          <RunRow key={r.id} r={r} job={r.jobId ? names.get(r.jobId) : undefined} t={t} date={fmtDateTime(r.startedAt, lang)} />
        ))}
        {!page.items.length && (
          <div className="muted" style={{ padding: 16, fontSize: 12.5 }}>
            {t.runs.none}
          </div>
        )}
        <Pager {...page} href={(p) => withParams("/runs", { ...base, result: result || null, page: p })} t={t} />
      </div>
      {all.length >= RUNS_CAP && (
        <p className="mono muted" style={{ fontSize: 10.5, margin: 0 }}>
          {fmt(t.runs.cap, { n: RUNS_CAP })}
        </p>
      )}
    </>
  );
}

function RunRow({ r, job, t, date }: { r: RunSummary; job?: { title: string; company: string }; t: Dict; date: string }) {
  return (
    <Link href={`/runs/${r.id}`} className="jrow">
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--ink)" }}>
          {job ? `${job.title} · ${job.company}` : `${kindLabel(r.kind, t)}${r.site ? ` · ${r.site}` : ""}`}
        </span>
        {r.summary && (
          <span className="muted" style={{ display: "block", fontSize: 12, marginTop: 3, lineHeight: 1.45 }}>
            {r.summary}
          </span>
        )}
        <span className="mono muted" style={{ display: "block", fontSize: 10, marginTop: 4 }}>
          {[kindLabel(r.kind, t), r.site, date, r.agent].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span style={{ alignSelf: "start" }}>
        <ResultChip result={r.result} t={t} />
      </span>
    </Link>
  );
}
