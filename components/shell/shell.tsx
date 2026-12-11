import Link from "next/link";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";
import { Mark, Wordmark } from "../brand";
import { AccountMenu, type AccountStrings } from "./account-menu";
import { NavLinks } from "./nav-links";

/** Sidebar (desktop) / top bar (mobile) around every signed-in page. */
export async function Shell({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const { lang, t } = await getDict();
  const items = [
    { href: "/", label: t.nav.inbox },
    { href: "/jobs", label: t.nav.pipeline },
    { href: "/sources", label: t.nav.sources },
    { href: "/runs", label: t.nav.runs },
    { href: "/profile", label: t.nav.profile },
    { href: "/agents", label: t.nav.agents },
  ];
  const name = user.name?.trim() || user.email;
  const account: AccountStrings = {
    label: t.account.label,
    language: t.common.language,
    googleAccount: t.account.googleAccount,
    profile: t.nav.profile,
    signOut: t.common.signOut,
    signOutNote: t.account.signOutNote,
    languageNames: t.account.languageNames,
  };
  const menu = { lang, name, picture: user.picture, t: account };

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
          <span className="acct-sm">
            <AccountMenu variant="sheet" {...menu} />
          </span>
        </div>
        <nav className="nav" aria-label={t.nav.label}>
          <div className="lbl hide-sm" style={{ color: "var(--accent-bright)", marginBottom: 8 }}>
            {t.nav.label}
          </div>
          <NavLinks items={items} />
        </nav>
        <div className="side-foot">
          <AccountMenu variant="popover" {...menu} />
        </div>
      </aside>
      <main id="main" className="main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
