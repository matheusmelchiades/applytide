import type { JobEvent } from "@/lib/data/events";
import { isStage, RUN_KINDS, USER_ACTOR } from "@/lib/domain";
import type { Dict } from "@/lib/i18n/dictionaries";
import { fmt } from "@/lib/i18n/types";

export function eventTitle(e: Pick<JobEvent, "type" | "to">, t: Dict): string {
  if (e.type === "created") return t.events.created;
  if (e.type === "sent") return t.events.sent;
  if (e.type === "stage") return fmt(t.events.stage, { stage: isStage(e.to) ? t.stages[e.to] : e.to ?? "?" });
  return t.events.other;
}

export function kindLabel(kind: string, t: Dict): string {
  return (RUN_KINDS as readonly string[]).includes(kind) ? t.kinds[kind as (typeof RUN_KINDS)[number]] : kind;
}

/** Site status from Firestore → a known bucket for the chip. */
export function siteStatusBucket(status: string): "ok" | "partial" | "blocked" | "unknown" {
  const s = status.toLowerCase();
  if (s === "ok" || s === "works") return "ok";
  if (s === "blocked" || s === "off") return "blocked";
  if (s === "unknown" || !s) return "unknown";
  return "partial";
}

export function siteStatusClass(bucket: ReturnType<typeof siteStatusBucket>): string {
  return bucket === "ok" ? "chip outline" : bucket === "blocked" ? "chip dark" : bucket === "partial" ? "chip" : "chip neutral";
}

/** Who made a change: "You" for the signed-in user's own edits, else the agent's name. */
export function actorLabel(actor: string | null | undefined, t: Dict): string {
  if (!actor) return "";
  return actor === USER_ACTOR ? t.common.you : actor;
}
