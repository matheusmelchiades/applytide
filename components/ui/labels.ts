import type { JobEvent } from "@/lib/data/events";
import { isStage, RUN_KINDS } from "@/lib/domain";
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
