"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { markBlockerDone } from "@/lib/data/blockers";
import { setJobStage } from "@/lib/data/jobs";
import { isStage, USER_ACTOR } from "@/lib/domain";

export type ActionResult = { ok: true } | { ok: false; error: "invalid" | "notFound" | "failed" } | null;

const ID = /^[A-Za-z0-9_-]{1,128}$/;

export async function blockerDoneAction(blockerId: string): Promise<ActionResult> {
  const { uid } = await requireUser();
  if (!ID.test(blockerId)) return { ok: false, error: "invalid" };
  try {
    const res = await markBlockerDone(uid, blockerId, USER_ACTOR);
    if (!res.ok) return { ok: false, error: "notFound" };
  } catch (error) {
    console.error("blockerDoneAction failed", error);
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}

export async function setStageAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { uid } = await requireUser();
  const jobId = String(form.get("jobId") ?? "");
  const stage = form.get("stage");
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
  if (!ID.test(jobId) || !isStage(stage)) return { ok: false, error: "invalid" };
  try {
    const res = await setJobStage(uid, jobId, stage, { note, actor: USER_ACTOR, skipIfSame: true });
    if (!res.found) return { ok: false, error: "notFound" };
  } catch (error) {
    console.error("setStageAction failed", error);
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}
