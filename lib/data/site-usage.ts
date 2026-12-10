import "server-only";
import type { Blocker } from "./blockers";
import type { JobSummary } from "./jobs";
import { cleanSiteKey } from "./sites";

/** Open blockers that belong to a site: by their link, or by their job's posting link. */
export function blockersBySite(blockers: Blocker[], jobs: JobSummary[]): Map<string, Blocker[]> {
  const jobSite = new Map(jobs.map((j) => [j.id, j.site]));
  const out = new Map<string, Blocker[]>();
  for (const b of blockers) {
    const key = (b.link ? cleanSiteKey(b.link) : null) ?? (b.jobId ? jobSite.get(b.jobId) ?? null : null);
    if (key) out.set(key, [...(out.get(key) ?? []), b]);
  }
  return out;
}
