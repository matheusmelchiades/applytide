"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { createAgent, isAccess, revokeAgent } from "@/lib/data/agents";
import type { ActionResult } from "./jobs";
import { DataError } from "@/lib/data/util";
import { line } from "./validate";

export type CreateAgentResult =
  | { ok: true; token: string; idPrefix: string; name: string }
  | { ok: false; error: "invalid" | "limit" | "failed" }
  | null;

/**
 * Create an MCP token for the signed-in user. The token goes back to the
 * browser once, in this response, and only its hash is stored.
 */
export async function createAgentAction(_prev: CreateAgentResult, form: FormData): Promise<CreateAgentResult> {
  const { uid } = await requireUser();
  const name = line(form.get("name"), 80);
  const access = form.get("access");
  if (!name || !isAccess(access)) return { ok: false, error: "invalid" };
  try {
    const { token, id } = await createAgent(uid, name, access);
    refresh();
    return { ok: true, token, idPrefix: id.slice(0, 12), name };
  } catch (error) {
    if (error instanceof DataError) return { ok: false, error: "limit" };
    console.error("createAgentAction failed", error);
    return { ok: false, error: "failed" };
  }
}

/**
 * Revoke one of the signed-in user's tokens. It stops working on the next
 * MCP call; other agents are untouched. Another user's id is "notFound".
 */
export async function revokeAgentAction(id: string): Promise<ActionResult> {
  const { uid } = await requireUser();
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) return { ok: false, error: "invalid" };
  try {
    if (!(await revokeAgent(uid, id))) return { ok: false, error: "notFound" };
    refresh();
    return { ok: true };
  } catch (error) {
    console.error("revokeAgentAction failed", error);
    return { ok: false, error: "failed" };
  }
}
