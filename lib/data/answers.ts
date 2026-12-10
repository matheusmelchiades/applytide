import "server-only";
import type { DocumentData } from "firebase-admin/firestore";
import { requireOwner } from "@/lib/auth/session";
import { getDb } from "@/lib/firestore";
import { fail, iso, str, strList } from "./util";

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
export async function answersUsedOn(jobId: string): Promise<Answer[]> {
  await requireOwner();
  try {
    const snap = await getDb().collection("answers").where("usedInJobs", "array-contains", jobId).get();
    return snap.docs.map((d) => toAnswer(d.id, d.data())).sort((a, b) => a.question.localeCompare(b.question));
  } catch (error) {
    fail("answersUsedOn", error);
  }
}
