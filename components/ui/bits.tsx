import Link from "next/link";
import type { ReactNode } from "react";
import type { Stage } from "@/lib/domain";
import type { Dict } from "@/lib/i18n/dictionaries";
import { fmt } from "@/lib/i18n/types";

export function Chevron() {
  return (
    <svg className="chev" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 6l4 4 4-4" fill="none" stroke="#5A6670" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Collapsible section with the design's label + hairline + count + chevron. */
export function Section({ title, count, open = true, children }: { title: string; count?: number | string; open?: boolean; children: ReactNode }) {
  return (
    <details className="sec" open={open}>
      <summary>
        <span className="lbl">{title}</span>
        <span className="rule" aria-hidden="true" />
        {count !== undefined && (
          <span className="mono muted" style={{ fontSize: 10.5 }}>
            {count}
          </span>
        )}
        <Chevron />
      </summary>
      <div className="sec-body">{children}</div>
    </details>
  );
}

export function StageChip({ stage, t }: { stage: Stage; t: Dict }) {
  return <span className={`chip stage-${stage}`}>{t.stages[stage]}</span>;
}

export function ResultChip({ result, t }: { result: "ok" | "blocked" | "error" | null; t: Dict }) {
  if (!result) return <span className="chip outline">{t.results.running}</span>;
  const cls = result === "ok" ? "chip outline" : result === "blocked" ? "chip" : "chip dark";
  return <span className={cls}>{t.results[result]}</span>;
}

export function Stars({ rating }: { rating: number | null }) {
  if (!rating) return null;
  return (
    <span style={{ color: "var(--accent)" }} aria-label={`${rating}/5`}>
      {"★".repeat(Math.min(5, Math.max(0, rating)))}
    </span>
  );
}

export function PageHeader({ label, title, lead, children }: { label: string; title: ReactNode; lead?: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div style={{ minWidth: 0 }}>
        <div className="lbl muted">{label}</div>
        <h1 className="h1">{title}</h1>
        {lead && <p className="lead">{lead}</p>}
      </div>
      {children}
    </header>
  );
}

/** Previous / next links that keep the other search params. */
export function Pager({
  page,
  pages,
  from,
  to,
  total,
  href,
  t,
}: {
  page: number;
  pages: number;
  from: number;
  to: number;
  total: number;
  href: (page: number) => string;
  t: Dict;
}) {
  if (pages <= 1) return null;
  return (
    <nav className="pager" aria-label={fmt(t.actions.pageOf, { from, to, total })}>
      <span className="mono muted" style={{ fontSize: 10.5 }}>
        {fmt(t.actions.pageOf, { from, to, total })}
      </span>
      <span style={{ display: "flex", gap: 8 }}>
        {page > 1 ? (
          <Link className="tab" href={href(page - 1)} aria-label={t.actions.previousPage} scroll={false}>
            {t.actions.previous}
          </Link>
        ) : (
          <span className="tab" aria-disabled="true" style={{ opacity: 0.5 }}>
            {t.actions.previous}
          </span>
        )}
        {page < pages ? (
          <Link className="tab" href={href(page + 1)} aria-label={t.actions.nextPage} scroll={false}>
            {t.actions.next}
          </Link>
        ) : (
          <span className="tab" aria-disabled="true" style={{ opacity: 0.5 }}>
            {t.actions.next}
          </span>
        )}
      </span>
    </nav>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

/** Build "/path?a=1&b=2", dropping empty values. */
export function withParams(path: string, params: Record<string, string | number | boolean | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === "" || v === false) continue;
    q.set(k, v === true ? "1" : String(v));
  }
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

export function ExternalLink({ href, children, className = "go" }: { href: string; children: ReactNode; className?: string }) {
  // Only http(s) links from agent data are rendered as links.
  if (!/^https?:\/\//i.test(href)) return null;
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span aria-hidden="true">↗</span>
    </a>
  );
}
