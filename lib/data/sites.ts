import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { LEARNING_KINDS, USER_ACTOR } from "@/lib/domain";
import { siteKey } from "@/lib/mcp/util";
import { isDocId, userCol } from "./db";
import { DataError, fail, iso, ms, str, strList } from "./util";

export type LearningKind = (typeof LEARNING_KINDS)[number];

export type Learning = {
  id: string;
  siteId: string;
  kind: LearningKind;
  text: string;
  confirmed: boolean;
  suspect: boolean;
  failures: number;
  evidenceRunId: string | null;
  createdBy: string | null;
  createdAt: string | null;
  updatedBy: string | null;
};

export type Site = {
  domain: string;
  kind: string | null;
  status: string;
  access: string | null;
  fields: string[];
  knownBlocks: string[];
  lastCheckedAt: string | null;
  updatedAt: string | null;
};

/** Valid site keys look like hostnames. */
export function cleanSiteKey(input: string): string | null {
  const key = siteKey(input);
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(key) && key.length <= 253 ? key : null;
}

function toSite(domain: string, d: DocumentData): Site {
  return {
    domain,
    kind: str(d.kind),
    status: str(d.status) ?? "unknown",
    access: str(d.access),
    fields: strList(d.fields),
    knownBlocks: strList(d.knownBlocks),
    lastCheckedAt: iso(d.lastCheckedAt),
    updatedAt: iso(d.updatedAt),
  };
}

export function toLearning(id: string, d: DocumentData): Learning {
  const failures = typeof d.failures === "number" ? d.failures : 0;
  const confirmed = d.confirmed === true;
  return {
    id,
    siteId: str(d.siteId) ?? "",
    kind: (LEARNING_KINDS as readonly string[]).includes(d.kind) ? d.kind : "tip",
    text: typeof d.text === "string" ? d.text : "",
    confirmed,
    // Same rule as the playbook the agents read: unconfirmed and failed twice.
    suspect: !confirmed && failures >= 2,
    failures,
    evidenceRunId: str(d.evidenceRunId),
    createdBy: str(d.createdBy),
    createdAt: iso(d.createdAt),
    updatedBy: str(d.updatedBy),
  };
}

export async function listSites(uid: string): Promise<{ sites: Site[]; learnings: Map<string, Learning[]> }> {
  try {
    const [sitesSnap, learnSnap] = await Promise.all([userCol(uid, "sites").get(), userCol(uid, "site_learnings").get()]);
    const learnings = new Map<string, Learning[]>();
    for (const d of learnSnap.docs) {
      const l = toLearning(d.id, d.data());
      learnings.set(l.siteId, [...(learnings.get(l.siteId) ?? []), l]);
    }
    const sites = sitesSnap.docs.map((d) => toSite(d.id, d.data()));
    // A site known only through learnings still shows up.
    for (const key of learnings.keys()) {
      if (key && !sites.some((s) => s.domain === key)) sites.push(toSite(key, {}));
    }
    return { sites, learnings };
  } catch (error) {
    fail("listSites", error);
  }
}

/** Known sites for agents: what each one is and how much was learned there. */
export async function siteDirectory(uid: string) {
  const { sites, learnings } = await listSites(uid);
  return sites
    .map((s) => {
      const ls = learnings.get(s.domain) ?? [];
      return {
        site: s.domain,
        kind: s.kind,
        status: s.status,
        access: s.access,
        known_blocks: s.knownBlocks,
        learnings: ls.length,
        confirmed: ls.filter((l) => l.confirmed).length,
        tips: ls.filter((l) => l.kind === "tip" && !l.suspect).slice(0, 3).map((l) => l.text),
        updated_at: s.updatedAt,
      };
    })
    .sort((a, b) => b.confirmed - a.confirmed || b.learnings - a.learnings || a.site.localeCompare(b.site));
}

export async function getSite(uid: string, key: string): Promise<{ site: Site; learnings: Learning[] } | null> {
  if (!isDocId(key)) return null;
  try {
    const [snap, learnSnap] = await Promise.all([userCol(uid, "sites").doc(key).get(), userCol(uid, "site_learnings").where("siteId", "==", key).get()]);
    const learnings = learnSnap.docs
      .map((d) => toLearning(d.id, d.data()))
      .sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || ms(b.createdAt) - ms(a.createdAt));
    if (!snap.exists && !learnings.length) return null;
    return { site: toSite(key, snap.data() ?? {}), learnings };
  } catch (error) {
    fail("getSite", error);
  }
}

async function learningRef(uid: string, id: string) {
  if (!isDocId(id)) return null;
  const ref = userCol(uid, "site_learnings").doc(id);
  const snap = await ref.get();
  return snap.exists ? ref : null;
}

export async function confirmLearning(uid: string, id: string) {
  const ref = await learningRef(uid, id);
  if (!ref) return false;
  await ref.update({ confirmed: true, failures: 0, confirmedBy: USER_ACTOR, confirmedAt: FieldValue.serverTimestamp() });
  return true;
}

export async function editLearning(uid: string, id: string, kind: LearningKind, text: string) {
  const ref = await learningRef(uid, id);
  if (!ref) return false;
  await ref.update({ kind, text, updatedBy: USER_ACTOR, updatedAt: FieldValue.serverTimestamp() });
  return true;
}

export async function deleteLearning(uid: string, id: string) {
  const ref = await learningRef(uid, id);
  if (!ref) return false;
  await ref.delete();
  return true;
}

// --- Used by the MCP tools ---------------------------------------------------

/**
 * The playbook an agent reads before opening a site: access, status,
 * fields, known blocks and learnings, confirmed items first.
 */
export async function buildPlaybook(uid: string, input: string) {
  const key = siteKey(input);
  if (!isDocId(key)) return { site: key, known: false, note: "Not a valid site. Pass a domain or URL." };
  const [siteSnap, learningsSnap] = await Promise.all([
    userCol(uid, "sites").doc(key).get(),
    userCol(uid, "site_learnings").where("siteId", "==", key).get(),
  ]);

  const learnings = learningsSnap.docs
    .map((d) => {
      const l = d.data();
      return {
        id: d.id,
        kind: l.kind,
        text: l.text,
        confirmed: l.confirmed === true,
        // Unconfirmed items that failed twice are flagged, not hidden.
        suspect: l.confirmed !== true && Number(l.failures ?? 0) >= 2,
        evidence_run_id: l.evidenceRunId ?? null,
      };
    })
    .sort((a, b) => Number(b.confirmed) - Number(a.confirmed));

  if (!siteSnap.exists && learnings.length === 0) {
    return { site: key, known: false, note: "No playbook yet. Record what you learn with site_learn." };
  }

  const site = siteSnap.data() ?? {};
  return {
    site: key,
    known: true,
    kind: site.kind ?? null,
    status: site.status ?? "unknown",
    last_checked_at: site.lastCheckedAt ?? null,
    access: site.access ?? null,
    fields: site.fields ?? [],
    known_blocks: site.knownBlocks ?? [],
    learnings,
  };
}

/** Record a learning (unconfirmed) and make sure the site exists. The run is checked by the caller. */
export async function learnSite(uid: string, input: { runId: string; site: string; kind: LearningKind; text: string }, actor: string) {
  const key = siteKey(input.site);
  if (!cleanSiteKey(key)) throw new DataError("Not a valid site. Pass a domain or URL.");
  await userCol(uid, "sites").doc(key).set({ domain: key, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  const ref = await userCol(uid, "site_learnings").add({
    siteId: key,
    kind: input.kind,
    text: input.text,
    evidenceRunId: input.runId,
    confirmed: false,
    failures: 0,
    createdBy: actor,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { learningId: ref.id, site: key };
}
