"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { saveProfileBasics } from "@/lib/data/profile";
import { USER_ACTOR } from "@/lib/domain";
import type { ActionResult } from "./jobs";
import { lines, optLine } from "./validate";

export async function saveBasicsAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { uid } = await requireUser();
  const name = optLine(form.get("name"), 120);
  const headline = optLine(form.get("headline"), 200);
  const location = optLine(form.get("location"), 200);
  const email = optLine(form.get("email"), 200);
  const neverClaim = lines(form.get("neverClaim"), 50, 200);
  if (!name || headline === null || location === null || email === null || !neverClaim) return { ok: false, error: "invalid" };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "invalid" };
  try {
    await saveProfileBasics(uid, { name, headline, location, email, neverClaim }, USER_ACTOR);
  } catch (error) {
    console.error("saveBasicsAction failed", error);
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}
