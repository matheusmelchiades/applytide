"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { confirmLearning, deleteLearning, editLearning, type LearningKind } from "@/lib/data/sites";
import { LEARNING_KINDS } from "@/lib/domain";
import type { ActionResult } from "./jobs";

const ID = /^[A-Za-z0-9_-]{1,128}$/;

async function run(where: string, fn: () => Promise<boolean>): Promise<ActionResult> {
  try {
    if (!(await fn())) return { ok: false, error: "notFound" };
  } catch (error) {
    console.error(`${where} failed`, error);
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}

export async function confirmLearningAction(id: string): Promise<ActionResult> {
  const { uid } = await requireUser();
  if (!ID.test(id)) return { ok: false, error: "invalid" };
  return run("confirmLearning", () => confirmLearning(uid, id));
}

export async function editLearningAction(id: string, kind: string, text: string): Promise<ActionResult> {
  const { uid } = await requireUser();
  const clean = typeof text === "string" ? text.trim() : "";
  if (!ID.test(id) || !(LEARNING_KINDS as readonly string[]).includes(kind) || !clean || clean.length > 1000) {
    return { ok: false, error: "invalid" };
  }
  return run("editLearning", () => editLearning(uid, id, kind as LearningKind, clean));
}

export async function deleteLearningAction(id: string): Promise<ActionResult> {
  const { uid } = await requireUser();
  if (!ID.test(id)) return { ok: false, error: "invalid" };
  return run("deleteLearning", () => deleteLearning(uid, id));
}
