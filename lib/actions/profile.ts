"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { confirmAnswer, editAnswer } from "@/lib/data/answers";
import { removeCvFile } from "@/lib/data/cvs";
import { DataError } from "@/lib/data/util";
import {
  CONTACT_FIELDS,
  LINK_FIELDS,
  saveProfileBasics,
  saveProfileSection,
  type ContactField,
  type LinkField,
  type ProfileUpdate,
} from "@/lib/data/profile";
import { USER_ACTOR } from "@/lib/domain";
import type { ActionResult } from "./jobs";
import { isHttpUrl, lines, optLine, rows } from "./validate";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID = /^[A-Za-z0-9_-]{1,128}$/;

export async function saveBasicsAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { uid } = await requireUser();
  const name = optLine(form.get("name"), 120);
  const headline = optLine(form.get("headline"), 200);
  const location = optLine(form.get("location"), 200);
  const email = optLine(form.get("email"), 200);
  const neverClaim = lines(form.get("neverClaim"), 50, 200);
  if (!name || headline === null || location === null || email === null || !neverClaim) return { ok: false, error: "invalid" };
  if (email && !EMAIL.test(email)) return { ok: false, error: "invalid" };
  try {
    await saveProfileBasics(uid, { name, headline, location, email, neverClaim }, USER_ACTOR);
  } catch (error) {
    console.error("saveBasicsAction failed", error);
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}

/** Parse one Profile section from its form. Null means invalid input. */
function parseSection(section: string, form: FormData): ProfileUpdate | null {
  switch (section) {
    case "contact": {
      const contact = {} as Record<ContactField, string>;
      for (const f of CONTACT_FIELDS) {
        const v = optLine(form.get(f), 200);
        if (v === null) return null;
        contact[f] = v;
      }
      const links = {} as Record<LinkField, string>;
      for (const f of LINK_FIELDS) {
        const v = optLine(form.get(f), 500);
        if (v === null || (v && !isHttpUrl(v))) return null;
        links[f] = v;
      }
      if (!contact.name || (contact.email && !EMAIL.test(contact.email))) return null;
      return { section, contact, links };
    }
    case "rates": {
      const r = rows(form.get("rates"), 3, 20, 200);
      if (!r || r.some(([label, value]) => !label || !value)) return null;
      return { section, rates: r.map(([label, value, note]) => ({ label, value, note })) };
    }
    case "cvs": {
      const r = rows(form.get("cvs"), 3, 20, 500);
      if (!r || r.some(([name, url]) => !name || (url && !isHttpUrl(url)))) return null;
      return { section, cvs: r.map(([name, url, note]) => ({ name, url, note })) };
    }
    case "years": {
      const r = rows(form.get("years"), 2, 60, 80);
      if (!r) return null;
      const years = r.map(([tech, n]) => ({ tech, years: Number(n.replace(",", ".")) }));
      if (years.some((y) => !y.tech || !Number.isFinite(y.years) || y.years < 0 || y.years > 60)) return null;
      if (new Set(years.map((y) => y.tech.toLowerCase())).size !== years.length) return null;
      return { section, years };
    }
    case "guardrails": {
      const languages = lines(form.get("languages"), 20, 200);
      const neverClaim = lines(form.get("neverClaim"), 50, 200);
      if (!languages || !neverClaim) return null;
      return { section, languages, neverClaim };
    }
    case "search": {
      const skipWhen = lines(form.get("skipWhen"), 30, 200);
      const sources = lines(form.get("sources"), 20, 200);
      const dailyTarget = optCount(form.get("dailyTarget"), 100);
      const perSiteLimit = optCount(form.get("perSiteLimit"), 50);
      if (!skipWhen || !sources || dailyTarget === undefined || perSiteLimit === undefined) return null;
      const discover = form.get("discover") === "on";
      return { section, search: { skipWhen, sources, dailyTarget, perSiteLimit, discover } };
    }
    default:
      return null;
  }
}

/** An optional whole number from 1 to max: null when empty, undefined when invalid. */
function optCount(value: FormDataEntryValue | null, max: number): number | null | undefined {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) return null;
  if (!/^\d+$/.test(s)) return undefined;
  const n = Number(s);
  return n >= 1 && n <= max ? n : undefined;
}

export async function saveProfileSectionAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const { uid } = await requireUser();
  const update = parseSection(String(form.get("section") ?? ""), form);
  if (!update) return { ok: false, error: "invalid" };
  try {
    await saveProfileSection(uid, update, USER_ACTOR);
  } catch (error) {
    console.error("saveProfileSectionAction failed", error);
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}

export async function confirmAnswerAction(id: string): Promise<ActionResult> {
  const { uid } = await requireUser();
  if (!ID.test(id)) return { ok: false, error: "invalid" };
  try {
    if (!(await confirmAnswer(uid, id, USER_ACTOR))) return { ok: false, error: "notFound" };
  } catch (error) {
    console.error("confirmAnswerAction failed", error);
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}

export async function editAnswerAction(id: string, question: string, answer: string): Promise<ActionResult> {
  const { uid } = await requireUser();
  const q = typeof question === "string" ? question.trim() : "";
  const a = typeof answer === "string" ? answer.trim() : "";
  if (!ID.test(id) || !q || q.length > 2000 || !a || a.length > 10000) return { ok: false, error: "invalid" };
  try {
    if (!(await editAnswer(uid, id, q, a, USER_ACTOR))) return { ok: false, error: "notFound" };
  } catch (error) {
    console.error("editAnswerAction failed", error);
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}

export async function removeCvFileAction(id: string): Promise<ActionResult> {
  const { uid } = await requireUser();
  if (!ID.test(id)) return { ok: false, error: "invalid" };
  try {
    await removeCvFile(uid, id, USER_ACTOR);
  } catch (error) {
    if (error instanceof DataError) return { ok: false, error: "notFound" };
    console.error("removeCvFileAction failed", error);
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}
