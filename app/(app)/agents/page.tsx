import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { NewAgentForm } from "@/components/agents/new-agent-form";
import { Chevron, Empty, PageHeader, Section } from "@/components/ui/bits";
import { PageSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { listAgents } from "@/lib/data/agents";
import { fmtDateTime } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";
import { getDict } from "@/lib/i18n/server";
import { fmt } from "@/lib/i18n/types";
import { toolCatalog, TOOL_GROUPS, type ToolInfo } from "@/lib/mcp/catalog";
import { mcpUrl } from "@/lib/mcp-url";
import { AgentItem } from "./agent-item";

export const metadata: Metadata = { title: "Agents" };

export default function AgentsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AgentsView />
    </Suspense>
  );
}

async function AgentsView() {
  const { uid } = await requireUser();
  const { lang, t } = await getDict();
  await io();
  const [agents, tools, url] = await Promise.all([
    listAgents(uid),
    toolCatalog().catch((error) => {
      console.error("toolCatalog failed", error);
      return null;
    }),
    mcpUrl(),
  ]);
  const g = t.agents;
  // Active first, newest first within each.
  const sorted = [...agents].sort((a, b) => Number(a.disabled) - Number(b.disabled));
  const active = agents.filter((a) => !a.disabled).length;
  const w = t.welcome;

  return (
    <>
      <PageHeader label={t.nav.agents} title={g.title} lead={g.lead} />

      <div className="two">
        <section className="col" aria-labelledby="agents-h" style={{ gap: 12, minWidth: 0 }}>
          <div className="sec-head">
            <h2 id="agents-h" className="lbl" style={{ margin: 0 }}>
              {g.accessTitle}
            </h2>
            <span className="rule" aria-hidden="true" />
            <span className="mono muted" style={{ fontSize: 10.5 }}>
              {fmt(g.activeCount, { n: active })}
            </span>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>
            {g.accessHelp}
          </p>
          <details className="new-agent" open={agents.length === 0}>
            <summary className="btn">{g.newAgent}</summary>
            <div className="card" style={{ marginTop: 10 }}>
              <NewAgentForm mcpUrl={url} t={{ ...w, copyFailed: t.runs.copyFailed, invalid: t.actions.invalid, failed: t.actions.failed }} />
            </div>
          </details>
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
                    meta: [
                      a.createdAt ? fmt(g.created, { date: fmtDateTime(a.createdAt, lang) }) : "",
                      a.lastUsedAt ? fmt(g.lastUsed, { date: fmtDateTime(a.lastUsedAt, lang) }) : g.neverUsed,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  }}
                  labels={{
                    rw: g.rw,
                    ro: g.ro,
                    revoked: g.revoked,
                    viewRuns: g.viewRuns,
                    revoke: g.revoke,
                    revokeConfirm: g.revokeConfirm,
                    revokeNow: g.revokeNow,
                    keep: g.keep,
                    revoking: g.revoking,
                    errors: { invalid: t.actions.invalid, notFound: t.actions.notFound, failed: t.actions.failed },
                  }}
                />
              ))}
            </ul>
          ) : (
            <Empty>{g.none}</Empty>
          )}
        </section>

        <Section title={g.toolsTitle} count={tools?.length}>
          {tools ? <ToolCatalog tools={tools} t={t} /> : <div className="notice error">{g.toolsFailed}</div>}
        </Section>
      </div>
    </>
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
    <div className="col" style={{ gap: 14 }}>
      <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>
        {g.toolsLead}
      </p>
      {groups
        .filter(([, list]) => list.length)
        .map(([title, list]) => (
          <div key={title} className="col" style={{ gap: 6 }}>
            <h3 className="mono muted" style={{ margin: 0, fontSize: 10.5, fontWeight: 400 }}>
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
                      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                        {g.noInput}
                      </p>
                    )}
                    <div className="mono muted tool-lbl">{g.output}</div>
                    <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>{copy?.out ?? "—"}</p>
                  </div>
                </details>
              );
            })}
          </div>
        ))}
    </div>
  );
}
