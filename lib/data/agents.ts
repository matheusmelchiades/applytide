import "server-only";
import { randomBytes } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { AGENT_ACCESS, type AgentAccess } from "@/lib/domain";
import { sha256 } from "@/lib/mcp/util";
import { agentsCol, isUid } from "./db";
import { DataError, fail, iso, str } from "./util";

/**
 * MCP tokens. Stored only as SHA-256 hashes at agents/{hash}, with the uid
 * they act for and their access ("rw" or "ro"; missing means "rw").
 */
export type McpAgent = { id: string; uid: string; name: string; access: AgentAccess };

export type AgentInfo = {
  id: string;
  name: string;
  access: AgentAccess;
  disabled: boolean;
  createdAt: string | null;
  lastUsedAt: string | null;
};

export function newAgentToken(): string {
  return `at_${randomBytes(32).toString("hex")}`;
}

function accessOf(value: unknown): AgentAccess {
  return value === "ro" ? "ro" : "rw";
}

export function isAccess(value: unknown): value is AgentAccess {
  return typeof value === "string" && (AGENT_ACCESS as readonly string[]).includes(value);
}

/** Active tokens per user; revoke one to make room. */
export const MAX_AGENTS = 20;

/** Create a token for this user. The token is returned once and never stored. */
export async function createAgent(uid: string, name: string, access: AgentAccess = "rw"): Promise<{ token: string; id: string }> {
  if (!isUid(uid)) throw new Error("Invalid uid");
  const active = await agentsCol().where("uid", "==", uid).where("disabled", "==", false).count().get();
  if (active.data().count >= MAX_AGENTS) throw new DataError(`At most ${MAX_AGENTS} active agents.`);
  const token = newAgentToken();
  const id = sha256(token);
  await agentsCol().doc(id).create({
    uid,
    name,
    access,
    disabled: false,
    createdAt: FieldValue.serverTimestamp(),
    lastUsedAt: null,
  });
  return { token, id };
}

/**
 * Resolve a bearer token to its agent and uid. Unknown, disabled and
 * unlinked tokens (no uid yet: run the migration) are refused.
 */
export async function agentFromToken(token: string): Promise<McpAgent | null> {
  if (!token.startsWith("at_") || token.length > 200) return null;
  const id = sha256(token);
  const ref = agentsCol().doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.get("disabled") === true) return null;
  const uid = snap.get("uid");
  if (!isUid(uid)) return null;

  // Best effort; a failed timestamp update must not block the call.
  ref.update({ lastUsedAt: FieldValue.serverTimestamp() }).catch(() => {});
  return { id, uid, name: String(snap.get("name") ?? "agent"), access: accessOf(snap.get("access")) };
}

export async function listAgents(uid: string): Promise<AgentInfo[]> {
  try {
    const snap = await agentsCol().where("uid", "==", uid).get();
    return snap.docs
      .map((d) => ({
        id: d.id,
        name: str(d.get("name")) ?? "agent",
        access: accessOf(d.get("access")),
        disabled: d.get("disabled") === true,
        createdAt: iso(d.get("createdAt")),
        lastUsedAt: iso(d.get("lastUsedAt")),
      }))
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  } catch (error) {
    fail("listAgents", error);
  }
}

/** Revoke one of this user's tokens. Another user's id behaves like an unknown one. */
export async function revokeAgent(uid: string, id: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(id)) return false;
  const ref = agentsCol().doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.get("uid") !== uid) return false;
  await ref.update({ disabled: true, disabledAt: FieldValue.serverTimestamp() });
  return true;
}
