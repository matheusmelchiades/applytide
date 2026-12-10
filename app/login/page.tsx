import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Mark, Wordmark } from "@/components/brand";
import { LangSwitch } from "@/components/lang-switch";
import { Splash } from "@/components/splash";
import { getOwner } from "@/lib/auth/session";
import { getDict } from "@/lib/i18n/server";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <Suspense fallback={<Splash />}>
      <Login />
    </Suspense>
  );
}

async function Login() {
  if (await getOwner()) redirect("/");
  const { lang, t } = await getDict();

  return (
    <main className="login on-panel" lang={lang}>
      <div className="login-top">
        <LangSwitch lang={lang} label={t.common.language} />
      </div>
      <div className="login-body">
        <div className="login-brand">
          <Mark size={64} />
          <Wordmark width={176} />
        </div>
        <div className="login-card">
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p className="lbl" style={{ margin: 0, color: "var(--accent-bright)", display: "flex", alignItems: "center", gap: 6 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
              {t.login.label}
            </p>
            <h1 className="display" style={{ margin: 0, fontSize: 30, lineHeight: 1.15, color: "var(--on-panel)" }}>
              {t.login.title}
            </h1>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--on-panel-muted)" }}>{t.login.lead}</p>
          </div>
          <LoginForm t={t.login} genericError={t.common.genericError} />
          <div style={{ height: 1, background: "rgba(232,237,241,0.14)" }} />
          <p className="mono" style={{ margin: 0, fontSize: 11, lineHeight: 1.6, color: "#8C9AA6" }}>
            {t.login.agents}
          </p>
        </div>
      </div>
    </main>
  );
}
