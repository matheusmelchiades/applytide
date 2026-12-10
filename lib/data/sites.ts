import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { requireOwner } from "@/lib/auth/session";
import { LEARNING_KINDS, OWNER_ACTOR } from "@/lib/domain";
import { getDb } from "@/lib/firestore";
import { siteKey } from "@/lib/mcp/util";
import { fail, iso, ms, str, strList } from "./util";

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

export async function listSites(): Promise<{ sites: Site[]; learnings: Map<string, Learning[]> }> {
  await requireOwner();
  try {
    const db = getDb();
    const [sitesSnap, learnSnap] = await Promise.all([db.collection("sites").get(), db.collection("site_learnings").get()]);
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

export async function getSite(key: string): Promise<{ site: Site; learnings: Learning[] } | null> {
  await requireOwner();
  try {
    const db = getDb();
    const [snap, learnSnap] = await Promise.all([db.collection("sites").doc(key).get(), db.collection("site_learnings").where("siteId", "==", key).get()]);
    const learnings = learnSnap.docs
      .map((d) => toLearning(d.id, d.data()))
      .sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || ms(b.createdAt) - ms(a.createdAt));
    if (!snap.exists && !learnings.length) return null;
    return { site: toSite(key, snap.data() ?? {}), learnings };
  } catch (error) {
    fail("getSite", error);
  }
}

async function learningRef(id: string) {
  const ref = getDb().collection("site_learnings").doc(id);
  const snap = await ref.get();
  return snap.exists ? ref : null;
}

export async function confirmLearning(id: string) {
  await requireOwner();
  const ref = await learningRef(id);
  if (!ref) return false;
  await ref.update({ confirmed: true, failures: 0, confirmedBy: OWNER_ACTOR, confirmedAt: FieldValue.serverTimestamp() });
  return true;
}

export async function editLearning(id: string, kind: LearningKind, text: string) {
  await requireOwner();
  const ref = await learningRef(id);
  if (!ref) return false;
  await ref.update({ kind, text, updatedBy: OWNER_ACTOR, updatedAt: FieldValue.serverTimestamp() });
  return true;
}

export async function deleteLearning(id: string) {
  await requireOwner();
  const ref = await learningRef(id);
  if (!ref) return false;
  await ref.delete();
  return true;
}
