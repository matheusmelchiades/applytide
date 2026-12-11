"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type RefObject } from "react";
import { signOut } from "@/app/login/actions";
import { setLang } from "@/lib/i18n/actions";
import type { Lang } from "@/lib/i18n/types";

/** Same breakpoint as the shell's sidebar layout in globals.css. */
const DESKTOP = "(min-width: 1024px)";
const FOCUSABLE = 'a[href]:not([tabindex="-1"]), button:not([disabled]):not([tabindex="-1"])';

export type AccountStrings = {
  label: string;
  language: string;
  googleAccount: string;
  profile: string;
  signOut: string;
  signOutNote: string;
  languageNames: Record<Lang, string>;
};

type Props = {
  /** "sheet": avatar in the mobile top bar, bottom sheet. "popover": card at the foot of the desktop sidebar. */
  variant: "sheet" | "popover";
  lang: Lang;
  name: string;
  picture: string | null;
  t: AccountStrings;
};

/**
 * Account menu: language, profile and sign out. The shell renders one per
 * layout; each closes itself when the viewport crosses into the other layout.
 */
export function AccountMenu({ variant, lang, name, picture, t }: Props) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const sheet = variant === "sheet";

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Focus moves into the menu on open.
  useEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  }, [open]);

  // Esc closes; for the popover, so does a click outside it.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    };
    // On click rather than pointerdown, so focus returns to the trigger after
    // the browser has moved it to whatever was pressed.
    const onOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(true);
    };
    document.addEventListener("keydown", onKey);
    // The sheet's backdrop handles its own clicks, so a tap on it can't fall through.
    if (!sheet) document.addEventListener("click", onOutside, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onOutside, true);
    };
  }, [open, sheet, close]);

  // Close when this variant's layout goes away (rotation, window resize).
  useEffect(() => {
    if (!open) return;
    const query = window.matchMedia(DESKTOP);
    const onChange = () => {
      if (query.matches === sheet) setOpen(false);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [open, sheet]);

  // Lock the page behind the sheet.
  useEffect(() => {
    if (!open || !sheet) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [open, sheet]);

  const trigger = sheet ? (
    <button
      ref={triggerRef}
      type="button"
      className="acct-btn"
      aria-label={t.label}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={() => setOpen((v) => !v)}
    >
      <Avatar name={name} picture={picture} size={40} />
    </button>
  ) : (
    <button
      ref={triggerRef}
      type="button"
      className="acct-card"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={() => setOpen((v) => !v)}
    >
      <Avatar name={name} picture={picture} size={40} />
      <span className="acct-card-text">
        <span className="acct-card-name">{name}</span>
        <span className="mono acct-card-sub">
          {t.languageNames[lang]} · {t.googleAccount}
        </span>
      </span>
      <svg className="acct-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 15l6-6 6 6" />
      </svg>
    </button>
  );

  const content = <MenuContent lang={lang} t={t} onNavigate={() => close(false)} />;

  if (!sheet) {
    return (
      <div className="acct">
        {trigger}
        {open && (
          <div
            ref={panelRef}
            id={panelId}
            className="acct-pop"
            role="dialog"
            aria-label={t.label}
            onKeyDown={(event) => {
              // Tabbing past the last item closes the popover and lets focus move on.
              if (event.key !== "Tab" || event.shiftKey) return;
              const items = panelRef.current?.querySelectorAll(FOCUSABLE);
              if (items && document.activeElement === items[items.length - 1]) setOpen(false);
            }}
          >
            {content}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {trigger}
      {open && (
        <>
          <div className="acct-scrim" aria-hidden="true" onClick={() => close(true)} />
          <div
            ref={panelRef}
            id={panelId}
            className="acct-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t.label}
            onKeyDown={(event) => trapFocus(event, panelRef)}
          >
            <div className="acct-grab" aria-hidden="true" />
            <div className="acct-head">
              <Avatar name={name} picture={picture} size={48} />
              <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                <span className="acct-head-name">{name}</span>
                <span className="mono acct-head-sub">{t.googleAccount}</span>
              </span>
            </div>
            {content}
          </div>
        </>
      )}
    </>
  );
}

/** Language, profile and sign out: the part both variants share. */
function MenuContent({ lang, t, onNavigate }: { lang: Lang; t: AccountStrings; onNavigate: () => void }) {
  // The cookie is set on the server and the route refreshes in place, so the
  // menu stays open while the strings around it change.
  const [shown, setShown] = useOptimistic(lang);
  const [switching, startSwitch] = useTransition();
  const [signingOut, startSignOut] = useTransition();
  const labelId = useId();
  const options: Lang[] = ["pt", "en"];

  const pick = (next: Lang) => {
    if (next === shown) return;
    startSwitch(async () => {
      setShown(next);
      await setLang(next);
    });
  };

  // Arrow keys move the choice, as in a radio group.
  const onRadioKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const next = shown === "pt" ? "en" : "pt";
    pick(next);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-lang="${next}"]`)?.focus();
  };

  const leave = () =>
    startSignOut(async () => {
      // The server cookie is the session; Firebase on the client only holds a
      // sign-in in memory, but drop it too. Loaded here so the shell doesn't ship it.
      try {
        const { clientAuth, firebaseConfigured } = await import("@/lib/firebase/client");
        if (firebaseConfigured()) {
          const { signOut: clientSignOut } = await import("firebase/auth");
          await clientSignOut(await clientAuth());
        }
      } catch {}
      await signOut();
    });

  return (
    <>
      <span id={labelId} className="lbl" style={{ color: "var(--ink-muted)" }}>
        {t.language}
      </span>
      <div className="acct-seg" role="radiogroup" aria-labelledby={labelId} aria-busy={switching}>
        {options.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            data-lang={option}
            lang={option}
            aria-checked={shown === option}
            tabIndex={shown === option ? 0 : -1}
            onClick={() => pick(option)}
            onKeyDown={onRadioKey}
          >
            {t.languageNames[option]}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <Link className="acct-row" href="/profile" onClick={onNavigate}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
          </svg>
          {t.profile}
        </Link>
        <div className="acct-divider" />
        <button type="button" className="acct-row out" onClick={leave} aria-busy={signingOut}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 12H4" />
            <path d="M8 8l-4 4 4 4" />
            <path d="M13 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" />
          </svg>
          <span style={{ display: "flex", flexDirection: "column" }}>
            <span>{t.signOut}</span>
            <span className="acct-note">{t.signOutNote}</span>
          </span>
        </button>
      </div>
    </>
  );
}

/** Google photo when the session has one, else the first letter of the name. */
function Avatar({ name, picture, size }: { name: string; picture: string | null; size: number }) {
  const [broken, setBroken] = useState(false);
  const initial = (Array.from(name.trim())[0] ?? "?").toUpperCase();
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4) };
  if (picture && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote Google photo, not worth an image loader
      <img className="avatar" src={picture} alt="" referrerPolicy="no-referrer" style={style} onError={() => setBroken(true)} />
    );
  }
  return (
    <span className="avatar" style={style} aria-hidden="true">
      {initial}
    </span>
  );
}

/** Keep Tab and Shift+Tab inside the sheet. */
function trapFocus(event: KeyboardEvent<HTMLElement>, ref: RefObject<HTMLElement | null>) {
  if (event.key !== "Tab" || !ref.current) return;
  const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
