import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { requireOwner } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";
import { Mark, Wordmark } from "../brand";
import { LangSwitch } from "../lang-switch";
import { NavLinks } from "./nav-links";

/** Sidebar (desktop) / top bar (mobile) around every signed-in page. */
export async function Shell({ children }: { children: ReactNode }) {
  const owner = await requireOwner();
  const { lang, t } = await getDict();
  const items = [
    { href: "/", label: t.nav.inbox },
    { href: "/jobs", label: t.nav.pipeline },
    { href: "/sources", label: t.nav.sources },
    { href: "/runs", label: t.nav.runs },
    { href: "/profile", label: t.nav.profile },
    { href: "/agents", label: t.nav.agents },
  ];

  return (
    <div className="shell" lang={lang}>
      <a className="skip" href="#main">
        {t.common.skipToContent}
      </a>
      <aside className="side">
        <div className="langbar">
          <Link href="/" className="brand">
            <span className="mark-tile">
              <Mark size={36} />
            </span>
            <span>
              <Wordmark width={80} className="bname" />
              <span className="sr-only">{t.common.appName}</span>
              <span className="mono hide-sm" style={{ fontSize: 10.5, color: "var(--on-panel-muted)", marginTop: 4 }}>
                {t.common.tagline}
              </span>
            </span>
          </Link>
          <LangSwitch lang={lang} label={t.common.language} />
        </div>
        <nav className="nav" aria-label={t.nav.label}>
          <div className="lbl hide-sm" style={{ color: "var(--accent-bright)", marginBottom: 8 }}>
            {t.nav.label}
          </div>
          <NavLinks items={items} />
          <form action={signOut} className="nav-signout">
            <button type="submit">{t.common.signOut}</button>
          </form>
        </nav>
        <div className="side-foot">
          <span className="mono" style={{ fontSize: 10.5, color: "var(--on-panel-muted)", overflowWrap: "anywhere" }}>
            {t.common.signedInAs} {owner.email}
          </span>
          <form action={signOut}>
            <button type="submit" className="go on-dark" style={{ width: "100%" }}>
              {t.common.signOut}
            </button>
          </form>
        </div>
      </aside>
      <main id="main" className="main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
