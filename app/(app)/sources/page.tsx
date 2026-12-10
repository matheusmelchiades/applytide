import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, PageHeader, withParams } from "@/components/ui/bits";
import { siteStatusBucket, siteStatusClass } from "@/components/ui/labels";
import { SearchForm } from "@/components/ui/search-form";
import { PageSkeleton } from "@/components/ui/skeleton";
import { openBlockers } from "@/lib/data/blockers";
import { listJobs } from "@/lib/data/jobs";
import { blockersBySite } from "@/lib/data/site-usage";
import { listSites } from "@/lib/data/sites";
import { requireUser } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/types";

export const metadata: Metadata = { title: "Sources" };

export default function SourcesPage({ searchParams }: PageProps<"/sources">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Sources searchParams={searchParams} />
    </Suspense>
  );
}

const FILTERS = ["all", "pending", "ok", "partial", "blocked", "unknown"] as const;
type Filter = (typeof FILTERS)[number];

async function Sources({ searchParams }: { searchParams: PageProps<"/sources">["searchParams"] }) {
  const sp = await searchParams;
  const { uid } = await requireUser();
  const { t } = await getDict();
  const q = (typeof sp.q === "string" ? sp.q : "").trim().toLowerCase().slice(0, 100);
  const f: Filter = (FILTERS as readonly string[]).includes(String(sp.f)) ? (sp.f as Filter) : "all";

  const [{ sites, learnings }, jobs, blockers] = await Promise.all([listSites(uid), listJobs(uid), openBlockers(uid)]);
  const pending = blockersBySite(blockers, jobs);
  const rows = sites
    .map((s) => ({
      ...s,
      bucket: siteStatusBucket(s.status),
      used: jobs.filter((j) => j.site === s.domain).length,
      nLearnings: learnings.get(s.domain)?.length ?? 0,
      pend: pending.get(s.domain) ?? [],
    }))
    .sort((a, b) => Number(b.pend.length > 0) - Number(a.pend.length > 0) || b.used - a.used || a.domain.localeCompare(b.domain));
  const nPending = rows.filter((r) => r.pend.length).length;
  const list = rows.filter((r) => (f === "all" || (f === "pending" ? r.pend.length > 0 : r.bucket === f)) && (!q || r.domain.includes(q)));

  const tabs: [Filter, string][] = [
    ["all", `${t.sources.all} · ${rows.length}`],
    ["pending", `${t.sources.pending} · ${nPending}`],
    ...(["ok", "partial", "blocked", "unknown"] as const).filter((b) => rows.some((r) => r.bucket === b)).map((b): [Filter, string] => [b, t.siteStatus[b]]),
  ];

  return (
    <>
      <PageHeader
        label={t.sources.label}
        title={nPending ? fmt(t.sources.headline, { n: nPending, total: rows.length }) : fmt(t.sources.headlineNone, { total: rows.length })}
        lead={t.sources.lead}
      />
      <div className="col" style={{ gap: 10 }}>
        <SearchForm action="/sources" value={q} label={t.sources.search} placeholder={t.sources.placeholder} hidden={{ f: f === "all" ? "" : f }} />
        <nav className="tabs" aria-label={t.sources.filter}>
          {tabs.map(([id, label]) => (
            <Link key={id} className="tab" href={withParams("/sources", { q: q || null, f: id === "all" ? null : id })} aria-current={f === id ? "page" : undefined} scroll={false}>
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {list.length ? (
        <div className="cards">
          {list.map((x) => (
            <Link key={x.domain} href={`/sources/${encodeURIComponent(x.domain)}`} className="site-card">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                <span style={{ minWidth: 0 }}>
                  <span className="display" style={{ display: "block", fontSize: 17, color: "var(--ink)", overflowWrap: "anywhere" }}>
                    {x.domain}
                  </span>
                  {x.kind && (
                    <span className="mono muted" style={{ display: "block", fontSize: 10, marginTop: 3 }}>
                      {x.kind}
                    </span>
                  )}
                </span>
                <span className={siteStatusClass(x.bucket)}>{x.bucket === "partial" && x.status !== "partial" ? x.status.replace(/_/g, " ") : t.siteStatus[x.bucket]}</span>
              </div>
              <div style={{ display: "flex", gap: 16 }}>
                <span>
                  <span className="mono muted" style={{ display: "block", fontSize: 10 }}>
                    {t.sources.applications}
                  </span>
                  <span className="display" style={{ fontSize: 18, color: "var(--ink)" }}>
                    {x.used}
                  </span>
                </span>
                <span>
                  <span className="mono muted" style={{ display: "block", fontSize: 10 }}>
                    {t.sources.learnings}
                  </span>
                  <span className="display" style={{ fontSize: 18, color: "var(--ink)" }}>
                    {x.nLearnings}
                  </span>
                </span>
                <span style={{ minWidth: 0 }}>
                  <span className="mono muted" style={{ display: "block", fontSize: 10 }}>
                    {t.sources.signIn}
                  </span>
                  <span style={{ fontSize: 12.5, color: "var(--ink)" }}>{x.access ?? t.sources.unknownAccess}</span>
                </span>
              </div>
              <div className={x.pend.length ? "pend on" : "pend"}>{x.pend.length ? fmt(t.sources.waiting, { what: x.pend[0].what }) : t.sources.nothing}</div>
            </Link>
          ))}
        </div>
      ) : (
        <Empty>{rows.length ? t.sources.none : t.sources.empty}</Empty>
      )}
    </>
  );
}
