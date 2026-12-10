import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DoneButton } from "@/components/ui/done-button";
import { Empty, ExternalLink, Section, StageChip, withParams } from "@/components/ui/bits";
import { siteStatusBucket, siteStatusClass, actorLabel } from "@/components/ui/labels";
import { PageSkeleton } from "@/components/ui/skeleton";
import { openBlockers } from "@/lib/data/blockers";
import { listJobs } from "@/lib/data/jobs";
import { blockersBySite } from "@/lib/data/site-usage";
import { cleanSiteKey, getSite } from "@/lib/data/sites";
import { fmtDate, fmtDueDate } from "@/lib/format";
import { requireUser } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/types";
import { LearningItem } from "./learning-item";

export const metadata: Metadata = { title: "Playbook" };

export default function PlaybookPage({ params }: PageProps<"/sources/[site]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Playbook params={params} />
    </Suspense>
  );
}

const JOBS_SHOWN = 10;

async function Playbook({ params }: { params: PageProps<"/sources/[site]">["params"] }) {
  const { site: raw } = await params;
  const { uid } = await requireUser();
  const { lang, t } = await getDict();
  let decoded = "";
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    notFound();
  }
  const key = cleanSiteKey(decoded);
  if (!key) notFound();
  await io();
  const [found, jobs, blockers] = await Promise.all([getSite(uid, key), listJobs(uid), openBlockers(uid)]);
  if (!found) notFound();
  const { site, learnings } = found;

  const bucket = siteStatusBucket(site.status);
  const pending = blockersBySite(blockers, jobs).get(key) ?? [];
  const here = jobs.filter((j) => j.site === key).sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  const toReview = learnings.filter((l) => !l.confirmed).length;
  const err = { invalid: t.actions.invalid, notFound: t.actions.notFound, failed: t.actions.failed };

  return (
    <>
      <div className="col" style={{ gap: 10 }}>
        <Link href="/sources" className="mono" style={{ fontSize: 11, alignSelf: "flex-start", minHeight: 24 }}>
          ← {t.playbook.back}
        </Link>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className={siteStatusClass(bucket)}>{bucket === "partial" && site.status !== "partial" ? site.status.replace(/_/g, " ") : t.siteStatus[bucket]}</span>
          {site.kind && <span className="mono muted" style={{ fontSize: 10.5 }}>{site.kind}</span>}
        </div>
        <h1 className="display" style={{ margin: 0, fontSize: 28, lineHeight: 1.15, color: "var(--ink)", overflowWrap: "anywhere" }}>
          {site.domain}
        </h1>
        {site.lastCheckedAt && (
          <p className="mono muted" style={{ margin: 0, fontSize: 10.5 }}>
            {fmt(t.playbook.lastChecked, { date: fmtDate(site.lastCheckedAt, lang) })}
          </p>
        )}
      </div>

      <section className="stat-grid" aria-label={t.playbook.stats}>
        <div className="stat">
          <div className="lbl muted">{t.sources.applications}</div>
          <div className="n">{here.length}</div>
        </div>
        <div className="stat">
          <div className="lbl muted">{t.playbook.learnings}</div>
          <div className="n">{learnings.length}</div>
        </div>
        <div className="stat">
          <div className="lbl muted">{t.playbook.unconfirmed}</div>
          <div className="n">{toReview}</div>
        </div>
      </section>

      {pending.length > 0 && (
        <section className="col" style={{ gap: 10 }} aria-labelledby="pb-pending">
          <h2 id="pb-pending" className="lbl muted" style={{ margin: 0 }}>
            {t.playbook.pending} · {pending.length}
          </h2>
          {pending.map((b) => (
            <article key={b.id} className="handoff hot">
              <div className="title">{b.what}</div>
              {b.dueDate && <div className="when due mono" style={{ textAlign: "left" }}>{fmtDueDate(b.dueDate, lang)}</div>}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {b.link && (
                  <ExternalLink href={b.link} className="go on-dark">
                    {fmt(t.playbook.open, { site: site.domain })}
                  </ExternalLink>
                )}
                <DoneButton id={b.id} label={t.actions.done} errorText={t.actions.failed} dark />
              </div>
            </article>
          ))}
        </section>
      )}

      <Section title={t.playbook.access}>
        <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }}>{site.access ?? t.sources.unknownAccess}</p>
      </Section>

      <Section title={t.playbook.fields} count={site.fields.length}>
        {site.fields.length ? (
          <ul className="plain-list" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {site.fields.map((f) => (
              <li key={f} className="chip neutral">
                {f}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t.playbook.noFields}</p>
        )}
      </Section>

      <Section title={t.playbook.blocks} count={site.knownBlocks.length} open={site.knownBlocks.length > 0}>
        {site.knownBlocks.length ? (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.55 }}>
            {site.knownBlocks.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t.playbook.noBlocks}</p>
        )}
      </Section>

      <Section title={t.playbook.learnings} count={learnings.length}>
        {learnings.length ? (
          <ul className="plain-list">
            {learnings.map((l) => (
              <LearningItem
                key={l.id}
                l={l}
                labels={{
                  kinds: t.learningKinds,
                  confirmed: t.playbook.confirmed,
                  unconfirmed: t.playbook.unconfirmedFlag,
                  suspect: fmt(t.playbook.suspect, { n: l.failures }),
                  by: fmt(t.playbook.by, { who: actorLabel(l.updatedBy ?? l.createdBy, t) }) + (l.createdAt ? ` · ${fmtDate(l.createdAt, lang)}` : ""),
                  evidence: t.playbook.evidence,
                  kind: t.playbook.kind,
                  text: t.playbook.text,
                  confirm: t.actions.confirm,
                  edit: t.actions.edit,
                  delete: t.actions.delete,
                  save: t.actions.save,
                  cancel: t.actions.cancel,
                  deleteConfirm: t.playbook.deleteConfirm,
                  yesDelete: t.playbook.yesDelete,
                  errors: err,
                }}
              />
            ))}
          </ul>
        ) : (
          <Empty>{t.playbook.noLearnings}</Empty>
        )}
      </Section>

      <Section title={t.playbook.jobs} count={here.length}>
        {here.length ? (
          <div className="jrows">
            {here.slice(0, JOBS_SHOWN).map((j) => (
              <Link key={j.id} className="jrow" href={`/jobs/${j.id}`}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--ink)" }}>{j.title}</span>
                  <span className="mono muted" style={{ display: "block", fontSize: 10, marginTop: 3 }}>
                    {j.company} · {fmtDate(j.appliedAt ?? j.createdAt, lang)}
                  </span>
                </span>
                <StageChip stage={j.stage} t={t} />
              </Link>
            ))}
            {here.length > JOBS_SHOWN && (
              <Link href={withParams("/jobs", { q: key, view: "list" })} className="go" style={{ alignSelf: "flex-start", marginTop: 8 }}>
                {fmt(t.playbook.seeAll, { n: here.length })}
              </Link>
            )}
          </div>
        ) : (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t.playbook.noJobs}</p>
        )}
      </Section>
    </>
  );
}
