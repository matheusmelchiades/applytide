/**
 * Ready-made prompts for agents, shown on the Agents page.
 *
 * Prompts carry no personal facts: the agent reads them from the profile with
 * profile_get. The few values the app already knows (the user's name, the
 * language to reply in) are injected and highlighted; values the user still
 * has to give show as placeholders and are copied as [placeholder].
 * Prompt text is English whatever the UI language: it is read by agents.
 */

export type SegKind = "text" | "in" | "ph";
export type Seg = { t: string; kind: SegKind };
/** "in": a value the app injected. "ph": still to fill in. null/undefined: drop the token. */
export type Value = { t: string; kind: "in" | "ph" } | null | undefined;

export const injected = (t: string): Value => ({ t, kind: "in" });
export const placeholder = (t: string): Value => ({ t, kind: "ph" });

/** Split a template on {tokens} and fill each one. Unknown or empty tokens are dropped. */
export function fillSegs(template: string, vars: Record<string, Value>): Seg[] {
  const out: Seg[] = [];
  for (const part of template.split(/(\{\w+\})/)) {
    const m = /^\{(\w+)\}$/.exec(part);
    if (!m) {
      if (part) out.push({ t: part, kind: "text" });
      continue;
    }
    const v = vars[m[1]];
    if (v && v.t) out.push({ t: v.t, kind: v.kind });
  }
  return out;
}

/** The text that gets copied: placeholders become [placeholder]. */
export function segsToText(segs: Seg[]): string {
  return segs.map((s) => (s.kind === "ph" ? `[${s.t}]` : s.t)).join("");
}

export const PROMPTS = {
  start: `You are working in ApplyTide, the job-search system of {name}. Every action goes through the ApplyTide MCP.

Start with profile_get, without asking. The profile, the confirmed answers and the "never claim" list are the only source of facts about {name}. Don't use old CVs, documents or memory for facts.

How to decide:
- Fit: follow the fit rules in the profile.
- Before any application: job_find, so no job is applied to twice, and site_get, to read the site's playbook.
- Form questions: answer_find. If there is no confirmed answer and the question is a fact about {name}, don't guess: blocker_add with the exact question and move on.
- Passwords, codes, CAPTCHAs, terms, consents, government IDs and personal questions belong to {name}: leave the form at its furthest point, blocker_add with the link, and move on.

Log everything: run_start, run_log at each step, job_upsert and job_set_stage as jobs move, site_learn for anything new about a site, run_finish at the end.

End with a short summary in {lang}: blockers added (with links), what was sent and each weak point, what you skipped and why, and questions the profile couldn't answer.`,

  apply: `Apply to this job: {link}{anyway}

Follow the ApplyTide session rules. run_start kind=apply, then job_find by link and by company + role; if it exists, tell me its stage and stop. Read the posting, site_get, and check the profile's fit rules: if it fits, apply without asking; if it breaks a skip rule, tell me why in one line and stop. Fill the form only with profile facts and confirmed answers, check name, location and salary against the profile, submit and confirm the success page. Then job_set_stage applied, site_learn for anything new, run_finish. If a step is mine, leave it filled in and blocker_add with the link.`,

  applyAnyway: `
Apply even if it doesn't fit the profile's rules; record the weak point.`,

  profile: `Help {name} complete the ApplyTide profile so agents stop asking mid-application.

1. profile_get and answer_find to see what already exists.
2. Turn what I paste below into profile facts: experience (company, role, dates, what I did), years per technology, links, languages. Add nothing that isn't in my text.
3. Ask me in short batches, multiple choice when possible, only what is still missing: salary per contract type and currency, work authorization, relocation, fit rules, sources, daily target.{questions}
4. Save each confirmed answer with answer_save. For profile fields, give me the exact values to paste in Profile.

What I'm pasting:
{paste}`,

  profileQuestions: ` Also ask the open questions from my runs: `,

  debug: `This run failed: run_id {run}

run_get, read the steps, the screenshot and the site's playbook. Tell me in 3 lines what broke and why, then fix it: a site problem becomes site_learn; a prompt problem, tell me what to change; if it can be redone, redo it with a new run_start.`,

  daily: `ApplyTide daily routine for {name}. Don't ask questions: decide by the profile's rules and record what needs {name}.

1. run_start kind=sync. Read email since the last run: rejections → job_set_stage closed; invites, tests and interviews → job_set_stage and blocker_add with link and deadline; applications missing from ApplyTide → job_upsert. run_finish.
2. run_start kind=search. Search the profile's sources in order and apply following the session rules, up to {target} good applications and {limit} per site. Never apply twice (job_find).
3. run_finish, then a short summary in {lang}. Notify me only if a company replied or something has a deadline.`,
} as const;

/** Placeholder labels inside the prompts (English, like the prompts). */
export const PH = {
  link: "job link",
  run: "run_id",
  paste: "nothing pasted: ask me",
  target: "daily target",
  limit: "per-site limit",
} as const;

export const LANG_NAMES = { en: "English", pt: "Portuguese" } as const;

/** Open "Needs you" items that are questions for the user, for the profile prompt. */
export function openQuestions(items: { what: string }[], max = 5): string[] {
  return items
    .map((b) => b.what.trim())
    .filter((w) => w.endsWith("?"))
    .slice(0, max);
}
