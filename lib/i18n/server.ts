import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { dictionaries } from "./dictionaries";
import { isLang, LANG_COOKIE, type Lang } from "./types";

/** Language from the cookie; English when unset. Request-time, so call it inside <Suspense>. */
export const getLang = cache(async (): Promise<Lang> => {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : "en";
});

export async function getDict() {
  const lang = await getLang();
  return { lang, t: dictionaries[lang] };
}
