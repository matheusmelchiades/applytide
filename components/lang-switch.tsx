"use client";

import { useTransition } from "react";
import { setLang } from "@/lib/i18n/actions";
import type { Lang } from "@/lib/i18n/types";

export function LangSwitch({ lang, label }: { lang: Lang; label: string }) {
  const [pending, start] = useTransition();
  const pick = (next: Lang) => () => {
    if (next !== lang) start(() => setLang(next));
  };
  return (
    <div className="lang" role="group" aria-label={label}>
      <button type="button" aria-pressed={lang === "en"} disabled={pending} onClick={pick("en")} lang="en">
        EN
      </button>
      <button type="button" aria-pressed={lang === "pt"} disabled={pending} onClick={pick("pt")} lang="pt">
        PT
      </button>
    </div>
  );
}
