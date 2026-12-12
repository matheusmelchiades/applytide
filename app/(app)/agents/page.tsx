import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Chevron, Empty, PageHeader } from "@/components/ui/bits";
import { CopyButton } from "@/components/ui/copy-button";
import { PageSkeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/session";
import { listAgents, type AgentInfo } from "@/lib/data/agents";
import { openBlockers } from "@/lib/data/blockers";
import { getProfile, type Profile } from "@/lib/data/profile";
import { listRuns, type RunSummary } from "@/lib/data/runs";
import { fmtDateTime } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { getDict } from "@/lib/i18n/server";
import { fmt, type Lang } from "@/lib/i18n/types";
import { toolCatalog, TOOL_GROUPS, type ToolInfo } from "@/lib/mcp/catalog";
import { MCP_VERSION } from "@/lib/mcp/server";
import { mcpUrl } from "@/lib/mcp-url";
import { fillSegs, injected, LANG_NAMES, openQuestions, PH, placeholder, PROMPTS, segsToText, type Seg } from "@/lib/prompts";
import { AgentItem } from "./agent-item";
import { AgentsPanel } from "./agents-panel";
import { PromptCard } from "./prompt-card";
import { PromptText } from "./prompt-text";

export const metadata: Metadata = { title: "Agents" };

const DAY = 24 * 60 * 60 * 1000;

export default function AgentsPage({ searchParams }: PageProps<"/agents">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AgentsView searchParams={searchParams} />
    </Suspense>
  );
}

async function AgentsView({ searchParams }: { searchParams: PageProps<"/agents">["searchParams"] }) {
  const sp = await searchParams;
  const { uid } = await requireUser();
  const { lang, t } = await getDict();
  await io();
  const [agents, profile, runs, tools, url, blockers] = await Promise.all([
    listAgents(uid),
    getProfile(uid),
    listRuns(uid),
    toolCatalog().catch((error) => {
      console.error("toolCatalog failed", error);
      return null;
    }),
    mcpUrl(),
    openBlockers(uid),
  ]);
  const g = t.agents;
  const initial = sp.tab === "mcp" ? "mcp" : "ctx";

  return (
    <>
      <PageHeader label={t.nav.agents} title={g.title} />
      <Tabs
        label={g.tabsLabel}
        initial={initial}
        wide
        tabs={[
          { id: "ctx", label: g.tabs.ctx, lead: g.introCtx, content: <ContextTab profile={profile} questions={openQuestions(blockers)} lang={lang} t={t} /> },
          { id: "mcp", label: g.tabs.mcp, lead: g.introMcp, content: <McpTab agents={agents} runs={runs} tools={tools} url={url} lang={lang} t={t} /> },
        ]}
      />
    </>
  );
}

/* ---------- Instructions ---------- */

function Fold({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="sec" open={open}>
      <summary>
        <span className="lbl">{title}</span>
        <span className="rule" aria-hidden="true" />
        <Chevron />
      </summary>
      <div className="sec-body">{children}</div>
    </details>
  );
}

function SecHead({ id, title }: { id: string; title: string }) {
  return (
    <div className="sec-head">
      <h2 id={id} className="lbl" style={{ margin: 0 }}>
        {title}
      </h2>
      <span className="rule" aria-hidden="true" />
    </div>
  );
}

function ContextTab({ profile, questions, lang, t }: { profile: Profile; questions: string[]; lang: Lang; t: Dict }) {
  const g = t.agents;
  const c = g.cards;
  const copyT = { copy: g.copy, copied: g.copied };
  const name = profile.contact.name.trim();
  const who = name ? injected(name) : injected("the user");
  const replyIn = injected(LANG_NAMES[lang]);
  const start = fillSegs(PROMPTS.start, { name: who, lang: replyIn });
  const { dailyTarget, perSiteLimit, skipWhen, sources } = profile.search;
  const targets = {
    name: who,
    lang: replyIn,
    target: dailyTarget ? injected(String(dailyTarget)) : placeholder(PH.target),
    limit: perSiteLimit ? injected(String(perSiteLimit)) : placeholder(PH.limit),
  };
  const checkAndHunt = fillSegs(PROMPTS.checkAndHunt, targets);
  const applyDaily = fillSegs(PROMPTS.applyDaily, targets);
  const targetsMissing = !dailyTarget || !perSiteLimit;
  const searchMissing = !skipWhen.length || !sources.length;
  const cardT = { ...copyT, seePrompt: g.seePrompt };

  return (
    <div className="col" style={{ gap: 24, paddingTop: 4 }}>
      <p className="prompt-legend">
        <span>
          <span className="tok-in mono">{name || "the user"}</span> {g.legendIn}
        </span>
        <span>
          <span className="tok-ph mono">{PH.link}</span> {g.legendPh}
        </span>
      </p>

      {searchMissing && (
        <p className="notice" style={{ margin: 0 }}>
          {g.searchMissing}{" "}
          <Link href="/profile#search">{g.searchMissingLink}</Link>
        </p>
      )}

      <section className="dark-panel" aria-labelledby="start-h">
        <div className="prompt-head">
          <span style={{ minWidth: 0 }}>
            <span id="start-h" className="lbl" style={{ display: "block", color: "var(--accent-bright)" }}>
              {g.startTitle}
            </span>
            <span style={{ display: "block", fontSize: 12, color: "var(--on-panel-muted)", marginTop: 4 }}>{g.startLead}</span>
          </span>
          <CopyButton text={segsToText(start)} t={copyT} dark />
        </div>
        <details className="dark-fold">
          <summary>
            {g.seePrompt}
            <Chevron />
          </summary>
          <PromptText segs={start} dark />
        </details>
      </section>

      <section className="col" style={{ gap: 12 }} aria-labelledby="need-h">
        <SecHead id="need-h" title={g.needTitle} />
        <div className="prompt-grid">
          <PromptCard kind="apply" name={name} questions={[]} labels={c.apply} t={cardT} />
          <PromptCard kind="profile" name={name} questions={questions} labels={{ ...c.profile, note: fmt(c.profile.note, { n: questions.length }) }} t={cardT} />
          <PromptCard kind="debug" name={name} questions={[]} labels={c.debug} t={cardT} />
        </div>
      </section>

      <section className="col" style={{ gap: 12 }} aria-labelledby="daily-h">
        <SecHead id="daily-h" title={g.dailyTitle} />
        <div className="prompt-grid">
          <ScheduleCard
            labels={c.checkAndHunt}
            segs={checkAndHunt}
            copyT={copyT}
            seePrompt={g.seePrompt}
            missing={targetsMissing ? c.applyDaily.setInProfile : null}
          />
          <ScheduleCard
            labels={c.applyDaily}
            segs={applyDaily}
            copyT={copyT}
            seePrompt={g.seePrompt}
            missing={targetsMissing ? c.applyDaily.setInProfile : null}
          />
        </div>
      </section>

      <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.55 }}>
        {g.foot}
      </p>
    </div>
  );
}

type ScheduleLabels = { title: string; when: string; where: string; how: readonly string[] };

/** A prompt meant for a scheduled task. Copy is held back while a value it needs is missing. */
function ScheduleCard({
  labels,
  segs,
  copyT,
  seePrompt,
  missing = null,
}: {
  labels: ScheduleLabels;
  segs: Seg[];
  copyT: { copy: string; copied: string };
  seePrompt: string;
  missing?: string | null;
}) {
  return (
    <div className="prompt-card" style={{ gap: 12 }}>
      <div className="prompt-head" style={{ alignItems: "flex-start" }}>
        <span style={{ minWidth: 0 }}>
          <h3 className="display" style={{ margin: 0, fontSize: 15 }}>
            {labels.title}
          </h3>
          <span className="muted" style={{ display: "block", fontSize: 12.5, lineHeight: 1.5, marginTop: 4 }}>
            {labels.when}
          </span>
        </span>
        {!missing && <CopyButton text={segsToText(segs)} t={copyT} />}
      </div>
      <span className="mono" style={{ fontSize: 11.5 }}>
        {labels.where}
      </span>
      <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6 }}>
        {labels.how.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {missing && (
        <Link href="/profile#search" className="mono prompt-note">
          {missing}
        </Link>
      )}
      <details className="prompt-fold">
        <summary>
          {seePrompt}
          <Chevron />
        </summary>
        <PromptText segs={segs} />
      </details>
    </div>
  );
}

/* ---------- MCP ---------- */

function statusOf(agents: AgentInfo[], runs: RunSummary[], lang: Lang, t: Dict) {
  const s = t.agents.status;
  const active = agents.filter((a) => !a.disabled);
  const last = agents.map((a) => a.lastUsedAt).filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
  const now = Date.now();
  const failures = runs.filter((r) => r.result === "error" && r.startedAt && now - Date.parse(r.startedAt) < 7 * DAY).length;
  const status = !active.length ? s.noAgents : last && now - Date.parse(last) < DAY ? s.connected : s.idle;
  return [
    [s.status, status],
    [s.lastCall, last ? fmtDateTime(last, lang) : s.never],
    [s.version, `v${MCP_VERSION}`],
    [s.failures, String(failures)],
  ];
}

function McpTab({ agents, runs, tools, url, lang, t }: { agents: AgentInfo[]; runs: RunSummary[]; tools: ToolInfo[] | null; url: string; lang: Lang; t: Dict }) {
  const g = t.agents;
  const copyT = { copy: g.copy, copied: g.copied };
  const sorted = [...agents].sort((a, b) => Number(a.disabled) - Number(b.disabled));
  const n = tools?.length ?? 15;
  const cmd = `claude mcp add --transport http applytide ${url} \\\n  --header "Authorization: Bearer at_…"`;
  const connect = [
    { title: g.connect.claudeAi, steps: g.connect.claudeAiSteps, code: url },
    { title: g.connect.claudeCode, steps: g.connect.claudeCodeSteps.map((s) => fmt(s, { n })), code: cmd },
  ];

  return (
    <div className="col" style={{ gap: 20, paddingTop: 4 }}>
      <section className="dark-panel status-grid" aria-label={g.status.status}>
        {statusOf(agents, runs, lang, t).map(([l, v]) => (
          <div key={l}>
            <div className="mono" style={{ fontSize: 10, color: "var(--on-panel-muted)" }}>
              {l}
            </div>
            <div className="display" style={{ fontSize: 16, color: "var(--on-panel)", marginTop: 4 }}>
              {v}
            </div>
          </div>
        ))}
        <Link href="/runs?result=error" className="status-link mono">
          {g.failedRuns}
        </Link>
      </section>

      <AgentsPanel
        mcpUrl={url}
        t={{
          title: g.accessTitle,
          help: g.accessHelp,
          newAgent: g.newAgent,
          close: g.close,
          nameLabel: g.nameLabel,
          permLabel: g.permLabel,
          rw: g.rw,
          ro: g.ro,
          rwHelp: g.rwHelp,
          roHelp: g.roHelp,
          nameRequired: g.nameRequired,
          cancel: g.cancel,
          generate: g.generate,
          generating: g.generating,
          revealTitle: g.revealTitle,
          revealHelp: g.revealHelp,
          token: g.token,
          command: g.command,
          done: g.done,
          copy: g.copy,
          copied: g.copied,
          errors: { invalid: t.actions.invalid, limit: t.welcome.limit, failed: t.actions.failed },
        }}
      >
        {sorted.length ? (
          <ul className="plain-list col" style={{ gap: 8 }}>
            {sorted.map((a) => (
              <AgentItem
                key={a.id}
                a={{
                  id: a.id,
                  name: a.name,
                  access: a.access,
                  disabled: a.disabled,
                  meta: `${g.created} ${a.createdAt ? fmtDateTime(a.createdAt, lang) : "—"} · ${g.lastUsed} ${a.lastUsedAt ? fmtDateTime(a.lastUsedAt, lang) : g.neverUsed}`,
                }}
                labels={{
                  rw: g.rw,
                  ro: g.ro,
                  revoked: g.revoked,
                  viewRuns: g.viewRuns,
                  revoke: g.revoke,
                  revokeConfirm: g.revokeConfirm,
                  revokeNow: g.revokeNow,
                  cancel: g.cancel,
                  revoking: g.revoking,
                  errors: { invalid: t.actions.invalid, notFound: t.actions.notFound, failed: t.actions.failed },
                }}
              />
            ))}
          </ul>
        ) : (
          <Empty>{g.none}</Empty>
        )}
      </AgentsPanel>

      <div className="two">
        <div className="col" style={{ gap: 0, minWidth: 0 }}>
          <Fold title={g.connectTitle} open>
            {connect.map((c) => (
              <div key={c.title} className="prompt-card">
                <div className="prompt-head">
                  <h3 className="display" style={{ margin: 0, fontSize: 15 }}>
                    {c.title}
                  </h3>
                  <CopyButton text={c.code} t={copyT} />
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6 }}>
                  {c.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
                <pre className="soft-pre">{c.code}</pre>
              </div>
            ))}
          </Fold>
          <Fold title={g.faqTitle}>
            {g.faq.map((q) => (
              <div key={q.q} className="list-row">
                <div style={{ fontSize: 13, fontWeight: 500 }}>{q.q}</div>
                <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
                  {q.a}
                </div>
              </div>
            ))}
          </Fold>
        </div>
        <section className="col" aria-labelledby="tools-h" style={{ gap: 12, minWidth: 0 }}>
          <div className="sec-head">
            <h2 id="tools-h" className="lbl" style={{ margin: 0 }}>
              {fmt(g.toolsTitle, { n })}
            </h2>
            <span className="rule" aria-hidden="true" />
          </div>
          {tools ? <ToolCatalog tools={tools} t={t} /> : <div className="notice error">{g.toolsFailed}</div>}
        </section>
      </div>
    </div>
  );
}

function ToolCatalog({ tools, t }: { tools: ToolInfo[]; t: Dict }) {
  const g = t.agents;
  const byName = new Map(tools.map((x) => [x.name, x]));
  const grouped = new Set<string>(Object.values(TOOL_GROUPS).flat());
  const groups: [string, ToolInfo[]][] = [
    ...Object.entries(TOOL_GROUPS).map(([key, names]): [string, ToolInfo[]] => [
      g.groups[key as keyof typeof TOOL_GROUPS],
      names.map((n) => byName.get(n)).filter((x): x is ToolInfo => Boolean(x)),
    ]),
    [g.groups.other, tools.filter((x) => !grouped.has(x.name))],
  ];

  return (
    <div className="col" style={{ gap: 12 }}>
      {groups
        .filter(([, list]) => list.length)
        .map(([title, list]) => (
          <div key={title} className="col" style={{ gap: 6 }}>
            <h3 className="mono muted" style={{ margin: 0, fontSize: 10.5, fontWeight: 500 }}>
              {title}
            </h3>
            {list.map((x) => {
              const copy = g.tools[x.name];
              return (
                <details key={x.name} className="tool">
                  <summary>
                    <span className="mono tool-name">{x.name}</span>
                    <span className="tool-what">{copy?.what ?? x.description}</span>
                    <Chevron />
                  </summary>
                  <div className="tool-body">
                    {copy?.who && (
                      <div style={{ fontSize: 12 }}>
                        <span className="muted">{g.calledBy}: </span>
                        {copy.who}
                      </div>
                    )}
                    <span className={x.readOnly ? "chip outline" : "chip neutral"} style={{ alignSelf: "flex-start" }}>
                      {x.readOnly ? g.readOnlyTool : g.writeTool}
                    </span>
                    <div className="mono muted tool-lbl">{g.input}</div>
                    {x.params.length ? (
                      <ul className="plain-list tool-params">
                        {x.params.map((p) => (
                          <li key={p.name}>
                            <span className="mono">
                              {p.name}
                              {!p.required && <span className="muted">?</span>}
                            </span>{" "}
                            <span className="mono muted">{p.type}</span>
                            {!p.required && <span className="muted"> · {g.optional}</span>}
                            {p.description && <span className="tool-desc">{p.description}</span>}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="tool-params muted" style={{ margin: 0 }}>
                        {g.noInput}
                      </p>
                    )}
                    <div className="mono muted tool-lbl">{g.output}</div>
                    <p className="tool-params" style={{ margin: 0 }}>
                      {copy?.out ?? "—"}
                    </p>
                  </div>
                </details>
              );
            })}
          </div>
        ))}
    </div>
  );
}
