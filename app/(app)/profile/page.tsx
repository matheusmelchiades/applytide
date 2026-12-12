import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Empty, ExternalLink, PageHeader, Pager, Section, withParams } from "@/components/ui/bits";
import { actorLabel } from "@/components/ui/labels";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { listAnswers, type Answer } from "@/lib/data/answers";
import { listCvFiles } from "@/lib/data/cvs";
import { CONTACT_FIELDS, getProfile, LINK_FIELDS, type Profile } from "@/lib/data/profile";
import { paginate } from "@/lib/data/util";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { storageConfigured } from "@/lib/storage";
import type { Dict } from "@/lib/i18n/dictionaries";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/types";
import { AnswerItem, type AnswerView } from "./answer-item";
import { CvFiles } from "./cv-files";
import { EditSection } from "./edit-section";

export const metadata: Metadata = { title: "Profile" };

const FILTERS = ["all", "todo", "confirmed"] as const;
type Filter = (typeof FILTERS)[number];

export default function ProfilePage({ searchParams }: PageProps<"/profile">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProfileView searchParams={searchParams} />
    </Suspense>
  );
}

async function ProfileView({ searchParams }: { searchParams: PageProps<"/profile">["searchParams"] }) {
  const sp = await searchParams;
  const { uid } = await requireUser();
  const { lang, t } = await getDict();
  await io();
  const [profile, answers, cvFiles] = await Promise.all([getProfile(uid), listAnswers(uid), listCvFiles(uid)]);
  const p = t.profile;
  const filter: Filter = (FILTERS as readonly string[]).includes(String(sp.af)) ? (sp.af as Filter) : "all";
  const todo = answers.filter((a) => !a.confirmed);
  const shown = filter === "todo" ? todo : filter === "confirmed" ? answers.filter((a) => a.confirmed) : answers;
  const page = paginate(shown, Number(sp.ap ?? 1));

  const editLabels = {
    edit: t.actions.edit,
    save: t.actions.save,
    saving: t.actions.saving,
    saved: t.actions.saved,
    cancel: t.actions.cancel,
    invalid: t.actions.invalid,
    notFound: t.actions.notFound,
    failed: t.actions.failed,
  };
  const answerLabels = {
    question: p.question,
    answer: p.answer,
    confirmed: p.confirmed,
    unconfirmed: p.unconfirmed,
    confirm: t.actions.confirm,
    edit: t.actions.edit,
    save: t.actions.save,
    cancel: t.actions.cancel,
    errors: { invalid: t.actions.invalid, notFound: t.actions.notFound, failed: t.actions.failed },
  };
  const view = (a: Answer): AnswerView => ({
    id: a.id,
    question: a.question,
    answer: a.answer,
    confirmed: a.confirmed,
    meta: [a.usedCount ? fmt(p.used, { n: a.usedCount }) : "", a.site ?? "", a.createdBy ? fmt(p.by, { who: actorLabel(a.createdBy, t) }) : ""].filter(Boolean).join(" · "),
  });
  const maxYears = Math.max(1, ...profile.years.map((y) => y.years));

  return (
    <>
      <PageHeader label={t.nav.profile} title={p.title} lead={p.lead}>
        {profile.updatedAt && (
          <span className="mono muted" style={{ fontSize: 10.5 }}>
            {fmt(p.updated, { date: fmtDateTime(profile.updatedAt, lang) })}
          </span>
        )}
      </PageHeader>

      {!profile.exists && <div className="notice">{p.empty}</div>}

      <section className="todo-panel" aria-labelledby="todo-title">
        <details className="sec" open>
          <summary>
            <span id="todo-title" className="lbl" style={{ color: "var(--on-accent-soft)" }}>
              {p.toConfirm} · {todo.length}
            </span>
            <span className="rule" aria-hidden="true" style={{ background: "transparent" }} />
          </summary>
          {todo.length ? (
            <>
              <ul className="plain-list">
                {todo.slice(0, 5).map((a) => (
                  <AnswerItem key={a.id} a={view(a)} labels={answerLabels} />
                ))}
              </ul>
              {todo.length > 5 && (
                <Link className="go" href={withParams("/profile", { af: "todo" }) + "#answers"}>
                  {fmt(p.seeAll, { n: todo.length })} →
                </Link>
              )}
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: "var(--on-accent-soft)" }}>{p.toConfirmNone}</p>
          )}
        </details>
      </section>

      <div className="two">
        <Section title={p.contact}>
          <EditSection section="contact" title={p.contact} t={editLabels} view={<ContactView profile={profile} t={t} />} form={<ContactForm profile={profile} t={t} />} />
        </Section>
        <Section title={p.rates} count={profile.rates.length}>
          <EditSection
            section="rates"
            title={p.rates}
            t={editLabels}
            view={
              profile.rates.length ? (
                <div>
                  {profile.rates.map((r, i) => (
                    <div key={i} className="kv" style={{ gridTemplateColumns: "minmax(96px, 34%) minmax(0, 1fr) auto" }}>
                      <span>{r.label}</span>
                      <span>{r.value}</span>
                      <span className="mono muted" style={{ fontSize: 10 }}>
                        {r.note}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <Nothing t={t} />
              )
            }
            form={<LinesField name="rates" label={p.rates} hint={p.ratesHint} value={profile.rates.map((r) => [r.label, r.value, r.note])} />}
          />
        </Section>
      </div>

      <Section title={p.cvs} count={cvFiles.length + profile.cvs.length}>
        <CvFiles
          enabled={storageConfigured()}
          files={cvFiles.map((f) => ({
            id: f.id,
            name: f.name,
            note: f.note,
            size: f.size >= 1024 * 1024 ? `${(f.size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`,
            uploaded: fmtDate(f.uploadedAt, lang),
          }))}
          t={{
            files: p.cvFiles,
            filesHint: p.cvFilesHint,
            off: p.cvFilesOff,
            empty: p.cvFilesEmpty,
            file: p.cvFile,
            name: p.cvFileName,
            note: p.cvFileNote,
            upload: p.cvUpload,
            uploading: p.cvUploading,
            uploaded: p.cvUploaded,
            download: p.cvDownload,
            remove: p.cvRemove,
            removeConfirm: p.cvRemoveConfirm,
            cancel: t.actions.cancel,
            failed: p.cvFailed,
          }}
        />
        <span className="lbl muted" style={{ marginTop: 18 }}>
          {p.cvLinks}
        </span>
        <EditSection
          section="cvs"
          title={p.cvs}
          t={editLabels}
          view={
            profile.cvs.length ? (
              <div className="two" style={{ gap: 12 }}>
                {profile.cvs.map((c, i) => (
                  <div key={i} className="cv-card">
                    <span className="display" style={{ fontSize: 15, overflowWrap: "anywhere" }}>
                      {c.name}
                    </span>
                    {c.url && (
                      <span>
                        <ExternalLink href={c.url}>{hostOf(c.url)}</ExternalLink>
                      </span>
                    )}
                    {c.note && <span style={{ fontSize: 12, color: "var(--ink-muted)", lineHeight: 1.55 }}>{c.note}</span>}
                  </div>
                ))}
              </div>
            ) : (
              <Nothing t={t} />
            )
          }
          form={<LinesField name="cvs" label={p.cvs} hint={p.cvsHint} value={profile.cvs.map((c) => [c.name, c.url, c.note])} />}
        />
      </Section>

      <div className="two">
        <Section title={p.years} count={profile.years.length}>
          <EditSection
            section="years"
            title={p.years}
            t={editLabels}
            view={
              profile.years.length ? (
                <div>
                  {profile.years.map((y) => (
                    <div key={y.tech} className="bar-row">
                      <span style={{ overflowWrap: "anywhere" }}>{y.tech}</span>
                      <span className="bar" aria-hidden="true">
                        <span style={{ width: `${Math.round((y.years / maxYears) * 100)}%` }} />
                      </span>
                      <span className="mono muted" style={{ fontSize: 10.5, textAlign: "right" }}>
                        {fmt(p.yearsN, { n: y.years })}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <Nothing t={t} />
              )
            }
            form={<LinesField name="years" label={p.years} hint={p.yearsHint} value={profile.years.map((y) => [y.tech, String(y.years)])} />}
          />
        </Section>
        <Section title={p.guardrails}>
          <EditSection
            section="guardrails"
            title={p.guardrails}
            t={editLabels}
            view={
              <div className="col" style={{ gap: 14 }}>
                <ChipList label={p.neverClaim} items={profile.neverClaim} t={t} />
                <ChipList label={p.languages} items={profile.languages} t={t} />
              </div>
            }
            form={
              <>
                <LinesField name="neverClaim" label={p.neverClaim} hint={p.linesHint} value={profile.neverClaim.map((x) => [x])} />
                <LinesField name="languages" label={p.languages} hint={p.linesHint} value={profile.languages.map((x) => [x])} />
              </>
            }
          />
        </Section>
        <div id="search" style={{ scrollMarginTop: 16 }}>
          <Section title={p.search}>
            <EditSection
              section="search"
              title={p.search}
              t={editLabels}
              view={
                <div className="col" style={{ gap: 14 }}>
                  <ChipList label={p.skipWhen} items={profile.search.skipWhen} t={t} />
                  <ChipList label={p.sources} items={profile.search.sources} t={t} />
                  <div>
                    <div className="kv">
                      <span>{p.dailyTarget}</span>
                      <span>{profile.search.dailyTarget ?? p.notSet}</span>
                    </div>
                    <div className="kv">
                      <span>{p.perSiteLimit}</span>
                      <span>{profile.search.perSiteLimit ?? p.notSet}</span>
                    </div>
                    <div className="kv">
                      <span>{p.discover}</span>
                      <span>{profile.search.discover ? p.discoverOn : p.discoverOff}</span>
                    </div>
                  </div>
                </div>
              }
              form={
                <>
                  <LinesField name="skipWhen" label={p.skipWhen} hint={p.skipWhenHint} value={profile.search.skipWhen.map((x) => [x])} />
                  <LinesField name="sources" label={p.sources} hint={p.sourcesHint} value={profile.search.sources.map((x) => [x])} />
                  <NumberField name="dailyTarget" label={p.dailyTarget} hint={p.dailyTargetHint} max={100} value={profile.search.dailyTarget} />
                  <NumberField name="perSiteLimit" label={p.perSiteLimit} hint={p.perSiteLimitHint} max={50} value={profile.search.perSiteLimit} />
                  <div className="field">
                    <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <input type="checkbox" name="discover" defaultChecked={profile.search.discover} aria-describedby="discover-hint" />
                      {p.discover}
                    </label>
                    <span id="discover-hint" className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
                      {p.discoverHint}
                    </span>
                  </div>
                </>
              }
            />
          </Section>
        </div>
      </div>

      <section id="answers" className="col" aria-labelledby="answers-title" style={{ gap: 10, scrollMarginTop: 16 }}>
        <h2 id="answers-title" className="lbl muted" style={{ margin: 0 }}>
          {p.answers} · {answers.length}
        </h2>
        <nav className="tabs" aria-label={p.filter}>
          {FILTERS.map((f) => (
            <Link
              key={f}
              className="tab"
              href={withParams("/profile", { af: f === "all" ? null : f }) + "#answers"}
              aria-current={filter === f ? "page" : undefined}
              scroll={false}
            >
              {p.tabs[f]} · {f === "all" ? answers.length : f === "todo" ? todo.length : answers.length - todo.length}
            </Link>
          ))}
        </nav>
        {page.items.length ? (
          <ul className="plain-list">
            {page.items.map((a) => (
              <AnswerItem key={a.id} a={view(a)} labels={answerLabels} />
            ))}
          </ul>
        ) : (
          <Empty>{p.noAnswers}</Empty>
        )}
        <Pager {...page} href={(n) => withParams("/profile", { af: filter === "all" ? null : filter, ap: n }) + "#answers"} t={t} />
      </section>

      {profile.other.length > 0 && (
        <Section title={p.other} count={profile.other.length} open={false}>
          <p className="muted" style={{ margin: "0 0 6px", fontSize: 12 }}>
            {p.otherLead}
          </p>
          {profile.other.map(([k, v]) => (
            <div key={k} className="kv">
              <span className="mono">{k}</span>
              <span>{v}</span>
            </div>
          ))}
        </Section>
      )}
    </>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function Nothing({ t }: { t: Dict }) {
  return <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t.profile.nothing}</p>;
}

function ChipList({ label, items, t }: { label: string; items: string[]; t: Dict }) {
  return (
    <div className="col" style={{ gap: 8 }}>
      <span className="lbl muted">{label}</span>
      {items.length ? (
        <ul className="plain-list" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {items.map((x, i) => (
            <li key={i} className="chip neutral" style={{ whiteSpace: "normal" }}>
              {x}
            </li>
          ))}
        </ul>
      ) : (
        <Nothing t={t} />
      )}
    </div>
  );
}

function ContactView({ profile, t }: { profile: Profile; t: Dict }) {
  const f = t.profile.fields;
  const rows = [
    ...CONTACT_FIELDS.map((k) => [f[k], profile.contact[k]] as const),
    ...LINK_FIELDS.map((k) => [f[k], profile.links[k]] as const),
  ].filter(([, v]) => v);
  if (!rows.length) return <Nothing t={t} />;
  return (
    <div>
      {rows.map(([k, v]) => (
        <div key={k} className="kv">
          <span>{k}</span>
          <span>{/^https?:\/\//i.test(v) ? <ExternalLink href={v}>{hostOf(v)}</ExternalLink> : v}</span>
        </div>
      ))}
    </div>
  );
}

function ContactForm({ profile, t }: { profile: Profile; t: Dict }) {
  const f = t.profile.fields;
  const input = (name: string, label: string, value: string, type = "text", required = false) => (
    <div className="field" key={name}>
      <label htmlFor={`contact-${name}`}>{label}</label>
      <input id={`contact-${name}`} className="input" name={name} type={type} defaultValue={value} maxLength={type === "url" ? 500 : 200} required={required} />
    </div>
  );
  return (
    <>
      {CONTACT_FIELDS.map((k) => input(k, f[k], profile.contact[k], k === "email" ? "email" : "text", k === "name"))}
      {LINK_FIELDS.map((k) => input(k, f[k], profile.links[k], "url"))}
    </>
  );
}

function LinesField({ name, label, hint, value }: { name: string; label: string; hint: string; value: string[][] }) {
  const id = `lines-${name}`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        className="textarea"
        name={name}
        rows={Math.min(12, Math.max(4, value.length + 1))}
        defaultValue={value.map((r) => r.filter((c, i) => c || i < r.length - 1).join(" | ").replace(/( \| )+$/, "")).join("\n")}
        aria-describedby={`${id}-hint`}
      />
      <span id={`${id}-hint`} className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
        {hint}
      </span>
    </div>
  );
}

function NumberField({ name, label, hint, max, value }: { name: string; label: string; hint: string; max: number; value: number | null }) {
  const id = `num-${name}`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="input" name={name} type="number" inputMode="numeric" min={1} max={max} step={1} defaultValue={value ?? ""} aria-describedby={`${id}-hint`} style={{ maxWidth: 160 }} />
      <span id={`${id}-hint`} className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
        {hint}
      </span>
    </div>
  );
}
