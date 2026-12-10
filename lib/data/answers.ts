import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { keywords, similarity, siteKey } from "@/lib/mcp/util";
import { isDocId, userCol } from "./db";
import { DataError, fail, iso, str, strList } from "./util";

export type Answer = {
  id: string;
  question: string;
  answer: string;
  confirmed: boolean;
  site: string | null;
  usedCount: number;
  usedInJobs: string[];
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export function toAnswer(id: string, d: DocumentData): Answer {
  return {
    id,
    question: str(d.question) ?? "—",
    answer: typeof d.answer === "string" ? d.answer : "",
    confirmed: d.confirmed === true,
    site: str(d.site),
    usedCount: typeof d.usedCount === "number" ? d.usedCount : 0,
    usedInJobs: strList(d.usedInJobs),
    createdBy: str(d.createdBy),
    updatedBy: str(d.updatedBy),
    createdAt: iso(d.createdAt),
    updatedAt: iso(d.updatedAt),
  };
}

/** Answers that were sent on this job (answer_save with used_on_job_id). */
export async function answersUsedOn(uid: string, jobId: string): Promise<Answer[]> {
  if (!isDocId(jobId)) return [];
  try {
    const snap = await userCol(uid, "answers").where("usedInJobs", "array-contains", jobId).get();
    return snap.docs.map((d) => toAnswer(d.id, d.data())).sort((a, b) => a.question.localeCompare(b.question));
  } catch (error) {
    fail("answersUsedOn", error);
  }
}

// --- Used by the MCP tools ---------------------------------------------------

const MIN_SCORE = 0.25;
const ANSWERS_CAP = 1000;

/** Up to 3 saved answers closest to a form question. */
export async function findAnswers(uid: string, question: string, site?: string) {
  const words = keywords(question);
  const key = site ? siteKey(site) : null;
  const snap = await userCol(uid, "answers").limit(ANSWERS_CAP).get();
  return snap.docs
    .map((d) => {
      const a = d.data();
      let score = similarity(words, a.keywords ?? []);
      if (key && a.site === key) score += 0.1;
      return { d, a, score };
    })
    .filter((r) => r.score >= MIN_SCORE)
    .sort((x, y) => y.score - x.score || Number(y.a.confirmed) - Number(x.a.confirmed))
    .slice(0, 3)
    .map(({ d, a, score }) => ({
      answer_id: d.id,
      question: a.question,
      answer: a.answer,
      confirmed: a.confirmed === true,
      site: a.site ?? null,
      source: a.createdBy ?? null,
      times_used: a.usedCount ?? 0,
      score: Math.round(score * 100) / 100,
    }));
}

/**
 * Save a reusable answer, or record that one was used on a job. Answers saved
 * by agents start unconfirmed; changing a confirmed answer's text unconfirms it.
 * The run, if any, is checked by the caller.
 */
export async function saveAnswer(
  uid: string,
  input: { question: string; answer: string; site?: string; answerId?: string; usedOnJobId?: string; runId?: string },
  actor: string,
): Promise<{ answerId: string; confirmed: boolean }> {
  const answers = userCol(uid, "answers");
  if (input.usedOnJobId && !(await userCol(uid, "jobs").doc(checkId(input.usedOnJobId, "Job")).get()).exists) {
    throw new DataError(`Job ${input.usedOnJobId} not found.`);
  }
  const usage = input.usedOnJobId
    ? { usedCount: FieldValue.increment(1), usedInJobs: FieldValue.arrayUnion(input.usedOnJobId) }
    : {};

  if (input.answerId) {
    const ref = answers.doc(checkId(input.answerId, "Answer"));
    const snap = await ref.get();
    if (!snap.exists) throw new DataError(`Answer ${input.answerId} not found.`);
    const changed = snap.get("answer") !== input.answer;
    await ref.update({
      question: input.question,
      answer: input.answer,
      keywords: keywords(input.question),
      ...(changed ? { confirmed: false } : {}),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor,
      ...usage,
    });
    return { answerId: ref.id, confirmed: changed ? false : snap.get("confirmed") === true };
  }

  const ref = await answers.add({
    question: input.question,
    answer: input.answer,
    keywords: keywords(input.question),
    site: input.site ? siteKey(input.site) : null,
    confirmed: false,
    usedCount: input.usedOnJobId ? 1 : 0,
    usedInJobs: input.usedOnJobId ? [input.usedOnJobId] : [],
    createdBy: actor,
    runId: input.runId ?? null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { answerId: ref.id, confirmed: false };
}

function checkId(id: string, what: string): string {
  if (!isDocId(id)) throw new DataError(`${what} ${id} not found.`);
  return id;
}

// --- Used by the Profile page ------------------------------------------------

/** Every saved answer: unconfirmed first, then most used, then A–Z. */
export async function listAnswers(uid: string): Promise<Answer[]> {
  try {
    const snap = await userCol(uid, "answers").limit(ANSWERS_CAP).get();
    return snap.docs
      .map((d) => toAnswer(d.id, d.data()))
      .sort((a, b) => Number(a.confirmed) - Number(b.confirmed) || b.usedCount - a.usedCount || a.question.localeCompare(b.question));
  } catch (error) {
    fail("listAnswers", error);
  }
}

async function answerRef(uid: string, id: string) {
  if (!isDocId(id)) return null;
  const ref = userCol(uid, "answers").doc(id);
  return (await ref.get()).exists ? ref : null;
}

/** The user vouches for an agent's answer; agents may now reuse it as confirmed. */
export async function confirmAnswer(uid: string, id: string, actor: string): Promise<boolean> {
  const ref = await answerRef(uid, id);
  if (!ref) return false;
  await ref.update({ confirmed: true, confirmedBy: actor, confirmedAt: FieldValue.serverTimestamp() });
  return true;
}

/** The user rewrites an answer; their own text counts as confirmed. */
export async function editAnswer(uid: string, id: string, question: string, answer: string, actor: string): Promise<boolean> {
  const ref = await answerRef(uid, id);
  if (!ref) return false;
  await ref.update({
    question,
    answer,
    keywords: keywords(question),
    confirmed: true,
    confirmedBy: actor,
    confirmedAt: FieldValue.serverTimestamp(),
    updatedBy: actor,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return true;
}
