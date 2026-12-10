export const LANGS = ["en", "pt"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "lang";

export function isLang(value: unknown): value is Lang {
  return value === "en" || value === "pt";
}

/** Same shape as the English dictionary, with any string values. */
export type DeepStrings<T> = { [K in keyof T]: T[K] extends string ? string : DeepStrings<T[K]> };
