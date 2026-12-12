import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { userCol } from "./db";
import { fail, iso } from "./util";

/** The raw profile document (profile/main), or null when the user hasn't filled it yet. */
export async function getProfileRaw(uid: string): Promise<Record<string, unknown> | null> {
  const snap = await userCol(uid, "profile").doc("main").get();
  return snap.exists ? (snap.data() ?? {}) : null;
}

// --- The fields the Profile page edits ---------------------------------------
// profile/main is free-form JSON that agents read verbatim. The app edits the
// fields below and never touches any other key (shown read-only as "other").

export const CONTACT_FIELDS = [
  "name",
  "headline",
  "email",
  "phone",
  "location",
  "timezone",
  "workAuthorization",
  "noticePeriod",
] as const;
export const LINK_FIELDS = ["linkedin", "github", "portfolio"] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];
export type LinkField = (typeof LINK_FIELDS)[number];

export type Rate = { label: string; value: string; note: string };
export type Cv = { name: string; url: string; note: string };
export type YearsRow = { tech: string; years: number };
/** How agents search and decide fit. Read by agents through profile_get (key "search"). */
export type SearchSettings = {
  skipWhen: string[];
  sources: string[];
  dailyTarget: number | null;
  perSiteLimit: number | null;
  /** Agents may also look beyond the sources (known sites, the web). On unless set to false. */
  discover: boolean;
};

export type Profile = {
  exists: boolean;
  updatedAt: string | null;
  contact: Record<ContactField, string>;
  links: Record<LinkField, string>;
  rates: Rate[];
  cvs: Cv[];
  years: YearsRow[];
  languages: string[];
  neverClaim: string[];
  search: SearchSettings;
  /** Keys the app doesn't edit, as short read-only text. */
  other: [string, string][];
};

const KNOWN = new Set<string>([
  ...CONTACT_FIELDS,
  "links",
  "rates",
  "cvs",
  "years",
  "languages",
  "neverClaim",
  "search",
  "updatedAt",
  "updatedBy",
]);

const text = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const texts = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function short(v: unknown): string {
  const s = typeof v === "string" ? v : JSON.stringify(v, (_k, x) => (iso(x) && typeof x !== "string" ? iso(x) : x));
  return (s ?? "").length > 160 ? `${s.slice(0, 157)}…` : (s ?? "");
}

/** What an apply run will need from the profile and can't find there. */
export async function profileGaps(uid: string): Promise<string[]> {
  const p = await getProfile(uid);
  const gaps: string[] = [];
  const raw = await getProfileRaw(uid);
  const hasFile = Array.isArray(raw?.cvFiles) && raw.cvFiles.length > 0;
  if (!hasFile) gaps.push("No CV file in the profile: don't generate or edit one; blocker_add asking the user to upload a CV in Profile, and don't submit forms that need a CV.");
  if (!p.contact.phone) gaps.push("No phone number in the profile: forms that require one become a blocker.");
  if (!p.rates.length) gaps.push("No salary expectations (rates) in the profile: salary questions become a blocker, never a guess.");
  return gaps;
}

export async function getProfile(uid: string): Promise<Profile> {
  try {
    const p = (await getProfileRaw(uid)) ?? null;
    const d = p ?? {};
    const links = obj(d.links);
    // Older profiles kept pay in a "salary" object; show it until rates are saved.
    const rates: Rate[] = Array.isArray(d.rates)
      ? d.rates.map((r) => ({ label: text(obj(r).label), value: text(obj(r).value), note: text(obj(r).note) })).filter((r) => r.label || r.value)
      : [];
    return {
      exists: p !== null,
      updatedAt: iso(d.updatedAt),
      contact: Object.fromEntries(CONTACT_FIELDS.map((f) => [f, text(d[f])])) as Record<ContactField, string>,
      links: Object.fromEntries(LINK_FIELDS.map((f) => [f, text(links[f])])) as Record<LinkField, string>,
      rates,
      cvs: Array.isArray(d.cvs)
        ? d.cvs.map((c) => ({ name: text(obj(c).name), url: text(obj(c).url), note: text(obj(c).note) || text(obj(c).lang) })).filter((c) => c.name || c.url)
        : [],
      years: Object.entries(obj(d.years))
        .filter(([, n]) => typeof n === "number" && Number.isFinite(n))
        .map(([tech, n]) => ({ tech, years: n as number }))
        .sort((a, b) => b.years - a.years || a.tech.localeCompare(b.tech)),
      languages: texts(d.languages),
      neverClaim: texts(d.neverClaim),
      search: {
        skipWhen: texts(obj(d.search).skipWhen),
        sources: texts(obj(d.search).sources),
        dailyTarget: count(obj(d.search).dailyTarget),
        perSiteLimit: count(obj(d.search).perSiteLimit),
        discover: obj(d.search).discover !== false,
      },
      other: Object.entries(d)
        .filter(([k]) => !KNOWN.has(k))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, short(v)]),
    };
  } catch (error) {
    fail("getProfile", error);
  }
}

export type ProfileUpdate =
  | { section: "contact"; contact: Record<ContactField, string>; links: Record<LinkField, string> }
  | { section: "rates"; rates: Rate[] }
  | { section: "cvs"; cvs: Cv[] }
  | { section: "years"; years: YearsRow[] }
  | { section: "guardrails"; languages: string[]; neverClaim: string[] }
  | { section: "search"; search: SearchSettings };

/** Save one section. Merges, so keys the app doesn't edit are kept. */
export async function saveProfileSection(uid: string, update: ProfileUpdate, actor: string) {
  const fields: Record<string, unknown> =
    update.section === "contact"
      ? { ...update.contact, links: update.links }
      : update.section === "rates"
        ? { rates: update.rates }
        : update.section === "cvs"
          ? { cvs: update.cvs }
          : update.section === "years"
            ? { years: Object.fromEntries(update.years.map((y) => [y.tech, y.years])) }
            : update.section === "search"
              ? { search: update.search }
              : { languages: update.languages, neverClaim: update.neverClaim };
  const ref = userCol(uid, "profile").doc("main");
  // Maps are replaced whole (set with merge would merge "links" and "years" key by key).
  await ref.firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const stamp = { updatedAt: FieldValue.serverTimestamp(), updatedBy: actor };
    if (snap.exists) tx.update(ref, { ...fields, ...stamp });
    else tx.set(ref, { ...fields, ...stamp });
  });
}

export type ProfileBasics = { name: string; headline: string; location: string; email: string; neverClaim: string[] };

/** The first fields of a profile, from /welcome. Merges, so it never drops what's already there. */
export async function saveProfileBasics(uid: string, basics: ProfileBasics, actor: string) {
  await userCol(uid, "profile").doc("main").set(
    { ...basics, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor },
    { merge: true },
  );
}

/** The fields /welcome edits, with empty strings for missing ones. */
export async function getProfileBasics(uid: string): Promise<ProfileBasics> {
  const p = (await getProfileRaw(uid)) ?? {};
  return {
    name: text(p.name),
    headline: text(p.headline),
    location: text(p.location),
    email: text(p.email),
    neverClaim: texts(p.neverClaim),
  };
}
