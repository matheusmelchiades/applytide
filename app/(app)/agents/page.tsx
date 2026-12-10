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
import { getProfile, type Profile } from "@/lib/data/profile";
import { listRuns, type RunSummary } from "@/lib/data/runs";
import { fmtDateTime } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { getDict } from "@/lib/i18n/server";
import { fmt, type Lang } from "@/lib/i18n/types";
import { toolCatalog, TOOL_GROUPS, type ToolInfo } from "@/lib/mcp/catalog";
import { MCP_VERSION } from "@/lib/mcp/server";
import { mcpUrl } from "@/lib/mcp-url";
import { AgentItem } from "./agent-item";
import { AgentsPanel } from "./agents-panel";
import { PromptCard, type PromptDef } from "./prompt-card";

export const metadata: Metadata = { title: "Agents" };

const REPO_URL = "https://github.com/matheusmelchiades/applytide#readme";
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
  const [agents, profile, runs, tools, url] = await Promise.all([
    listAgents(uid),
    getProfile(uid),
    listRuns(uid),
    toolCatalog().catch((error) => {
      console.error("toolCatalog failed", error);
      return null;
    }),
    mcpUrl(),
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
          { id: "ctx", label: g.tabs.ctx, lead: g.introCtx, content: <ContextTab profile={profile} url={url} t={t} /> },
          { id: "mcp", label: g.tabs.mcp, lead: g.introMcp, content: <McpTab agents={agents} runs={runs} tools={tools} url={url} lang={lang} t={t} /> },
        ]}
      />
    </>
  );
}

/* ---------- Instructions ---------- */

function startText(profile: Profile, t: Dict): string {
  const s = t.agents.start;
  const name = profile.contact.name.trim();
  const who = name || s.you;
  const lines = [name ? fmt(s.intro, { name }) : s.introNoName, "", s.before, s.step1, s.step2, s.step3, s.step4, "", s.rules];
  if (profile.neverClaim.length) lines.push(fmt(s.neverClaim, { name: who, list: profile.neverClaim.join(", ") }));
  lines.push(s.noInvent);
  if (profile.contact.location.trim()) lines.push(fmt(s.location, { location: profile.contact.location.trim() }));
  lines.push(fmt(s.handoffs, { name: who }));
  return lines.join("\n");
}

function contextText(profile: Profile, t: Dict): string {
  const f = t.agents.ctxFields;
  const c = profile.contact;
  const head = [c.name, c.headline].map((x) => x.trim()).filter(Boolean).join(" — ");
  const years = [...profile.years].sort((a, b) => b.years - a.years).slice(0, 8).map((y) => `${y.tech} ${y.years}`);
  const rows: [string, string][] = [
    [f.location, [c.location, c.timezone && `(${c.timezone})`].filter(Boolean).join(" ")],
    [f.languages, profile.languages.join(", ")],
    [f.years, years.join(", ")],
    [f.workAuthorization, c.workAuthorization],
    [f.noticePeriod, c.noticePeriod],
  ];
  return [head, ...rows.filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v.trim()}`)].filter(Boolean).join("\n");
}

function prompts(t: Dict): PromptDef[] {
  const p = t.agents.prompts;
  return [
    { id: "apply", title: p.apply.title, template: p.apply.text, fields: [] },
    {
      id: "debug",
      title: p.debug.title,
      template: p.debug.text,
      fields: [
        { key: "run", label: p.debug.run, ph: p.debug.runPh, required: true },
        { key: "obs", label: p.debug.obsLabel, ph: p.debug.obsPh, required: false, wrap: p.debug.obs },
      ],
    },
    {
      id: "teach",
      title: p.teach.title,
      template: p.teach.text,
      fields: [
        { key: "site", label: p.teach.site, ph: p.teach.sitePh, required: true },
        { key: "txt", label: p.teach.txt, ph: p.teach.txtPh, required: true },
      ],
    },
    { id: "gmail", title: p.gmail.title, template: p.gmail.text, fields: [] },
    {
      id: "interview",
      title: p.interview.title,
      template: p.interview.text,
      fields: [
        { key: "emp", label: p.interview.emp, ph: p.interview.empPh, required: true },
        { key: "when", label: p.interview.when, ph: p.interview.whenPh, required: true },
        { key: "fmt", label: p.interview.fmtLabel, ph: p.interview.fmtPh, required: false, wrap: p.interview.fmt },
      ],
    },
  ];
}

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

function ContextTab({ profile, url, t }: { profile: Profile; url: string; t: Dict }) {
  const g = t.agents;
  const copyT = { copy: g.copy, copied: g.copied };
  const start = startText(profile, t);
  const ctx = contextText(profile, t);
  return (
    <div className="col" style={{ gap: 20, paddingTop: 4 }}>
      <section className="dark-panel" aria-labelledby="start-h">
        <div className="prompt-head">
          <span style={{ minWidth: 0 }}>
            <span id="start-h" className="lbl" style={{ display: "block", color: "var(--accent-bright)" }}>
              {g.startTitle}
            </span>
            <span style={{ display: "block", fontSize: 12, color: "var(--on-panel-muted)", marginTop: 4 }}>{g.startLead}</span>
          </span>
          <CopyButton text={start} t={copyT} dark />
        </div>
        <details className="dark-fold">
          <summary>
            {g.showText}
            <Chevron />
          </summary>
          <pre>{start}</pre>
        </details>
      </section>

      <div className="two">
        <section className="col" style={{ gap: 10, minWidth: 0 }}>
          <Fold title={g.promptsTitle} open>
            {prompts(t).map((p) => (
              <PromptCard key={p.id} p={p} t={{ ...copyT, fillIn: g.fillIn, and: g.and }} />
            ))}
          </Fold>
        </section>
        <section className="col" style={{ gap: 0, minWidth: 0 }}>
          <Fold title={g.ctxTitle}>
            <div className="prompt-card">
              <div className="prompt-head">
                <span className="muted" style={{ fontSize: 12 }}>
                  {g.ctxLead}
                </span>
                {ctx && <CopyButton text={ctx} t={copyT} />}
              </div>
              {ctx ? <pre className="soft-pre">{ctx}</pre> : <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>{g.ctxEmpty}</p>}
            </div>
          </Fold>
          <Fold title={g.skillsTitle}>
            <ul className="plain-list">
              {Object.entries(g.skills).map(([n, d]) => (
                <li key={n} className="list-row">
                  <span className="mono" style={{ fontSize: 12, color: "var(--accent)" }}>
                    {n}
                  </span>
                  <span style={{ fontSize: 12.5, lineHeight: 1.5 }}>{d}</span>
                </li>
              ))}
            </ul>
          </Fold>
          <Fold title={g.docsTitle}>
            <ul className="plain-list">
              <li>
                <a className="doc-row" href={REPO_URL} target="_blank" rel="noreferrer">
                  <span style={{ minWidth: 0 }}>
                    <span className="doc-name">{g.docs.readme}</span>
                    <span className="doc-lead">{g.docs.readmeLead}</span>
                  </span>
                  <span className="mono doc-where">GitHub ↗</span>
                </a>
              </li>
              <li className="doc-row">
                <span style={{ minWidth: 0 }}>
                  <span className="doc-name">{g.docs.mcp}</span>
                  <span className="doc-lead mono" style={{ overflowWrap: "anywhere" }}>
                    {url}
                  </span>
                </span>
                <CopyButton text={url} t={copyT} />
              </li>
            </ul>
          </Fold>
        </section>
      </div>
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
  const n = tools?.length ?? 14;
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
