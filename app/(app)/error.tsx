"use client";

import { useSyncExternalStore } from "react";

const TEXT = {
  en: { title: "Something went wrong", body: "Try again in a moment. If it keeps happening, check the server logs.", retry: "Try again" },
  pt: { title: "Algo deu errado", body: "Tente de novo em instantes. Se continuar, veja os logs do servidor.", retry: "Tentar de novo" },
};

function readLang() {
  return /(?:^|; )lang=pt(?:;|$)/.test(document.cookie) ? "pt" : "en";
}

// Details stay in the server logs; the page only shows a generic message.
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  const lang = useSyncExternalStore(() => () => {}, readLang, () => "en" as const);
  const t = TEXT[lang];
  return (
    <div role="alert" className="col" style={{ maxWidth: 520 }}>
      <h1 className="h1">{t.title}</h1>
      <p className="lead">{t.body}</p>
      <div>
        <button type="button" className="btn" onClick={() => retry()}>
          {t.retry}
        </button>
      </div>
    </div>
  );
}
