"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Dict } from "@/lib/i18n/dictionaries";
import { clientAuth, firebaseConfigured } from "@/lib/firebase/client";
import { signIn } from "./actions";

type State = { kind: "idle" } | { kind: "loading" } | { kind: "denied"; email: string } | { kind: "error" };

export function LoginForm({ t, genericError }: { t: Dict["login"]; genericError: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });

  async function start() {
    setState({ kind: "loading" });
    try {
      const { GoogleAuthProvider, signInWithPopup, signOut } = await import("firebase/auth");
      const auth = await clientAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const { user } = await signInWithPopup(auth, provider);
      const result = await signIn(await user.getIdToken());
      // The server cookie is the session; drop the client-side sign-in.
      await signOut(auth).catch(() => {});
      if (result.ok) {
        router.replace(result.welcome ? "/welcome" : "/");
        return;
      }
      setState(result.reason === "denied" ? { kind: "denied", email: result.email } : { kind: "error" });
    } catch (error) {
      const code = (error as { code?: string })?.code ?? "";
      // Closing the popup is not an error worth showing.
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setState({ kind: "idle" });
        return;
      }
      console.error("sign-in failed", code);
      setState({ kind: "error" });
    }
  }

  if (!firebaseConfigured()) {
    return <p role="alert" className="login-alert">{t.notConfigured}</p>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {state.kind === "denied" && (
        <div role="alert" className="login-alert">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F4A259" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5" />
            <path d="M12 16h.01" />
          </svg>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
            <p style={{ margin: 0, fontWeight: 600, fontSize: 14, color: "var(--on-panel)" }}>{t.deniedTitle}</p>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--on-panel-muted)" }}>
              <span className="mono" style={{ color: "#F6C79B", wordBreak: "break-all" }}>{state.email}</span> {t.deniedBody}
            </p>
          </div>
        </div>
      )}
      {state.kind === "error" && (
        <p role="alert" className="login-alert">{genericError}</p>
      )}
      {state.kind === "loading" ? (
        <button type="button" className="cta" disabled aria-busy="true">
          <svg className="spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-6.2-8.56" />
          </svg>
          <span>{t.loading}</span>
        </button>
      ) : (
        <button type="button" className="cta" onClick={start}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
            <path d="M10 17l5-5-5-5" />
            <path d="M15 12H3" />
          </svg>
          <span>{state.kind === "denied" ? t.other : t.google}</span>
        </button>
      )}
    </div>
  );
}
