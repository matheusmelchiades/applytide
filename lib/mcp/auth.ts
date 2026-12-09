import { randomBytes } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getDb } from "@/lib/firestore";
import { sha256 } from "./util";

export type Agent = { id: string; name: string };

// Tokens are stored only as SHA-256 hashes: agents/{hash}.
export const AGENTS = "agents";

export function newAgentToken(): string {
  return `at_${randomBytes(32).toString("hex")}`;
}

export async function createAgent(name: string): Promise<{ token: string; id: string }> {
  const token = newAgentToken();
  const id = sha256(token);
  await getDb().collection(AGENTS).doc(id).set({
    name,
    disabled: false,
    createdAt: FieldValue.serverTimestamp(),
    lastUsedAt: null,
  });
  return { token, id };
}

export async function agentFromRequest(request: Request): Promise<Agent | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token.startsWith("at_")) return null;

  const id = sha256(token);
  const ref = getDb().collection(AGENTS).doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.get("disabled") === true) return null;

  // Best effort; a failed timestamp update must not block the call.
  ref.update({ lastUsedAt: FieldValue.serverTimestamp() }).catch(() => {});
  return { id, name: String(snap.get("name")) };
}
