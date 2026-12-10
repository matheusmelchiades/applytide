"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { isLang, LANG_COOKIE } from "./types";

// Not auth-checked on purpose: the sign-in page has the switch too, and the
// cookie only picks a language.
export async function setLang(lang: string) {
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: true,
  });
  refresh();
}
