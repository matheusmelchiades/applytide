// Shared enums for the MCP tools and the control app. No server imports here,
// so client components can use them too.

export const STAGES = ["queued", "applied", "screening", "interview", "offer", "stale", "closed"] as const;
export type Stage = (typeof STAGES)[number];

export const RUN_KINDS = ["apply", "search", "hunt", "sync", "signup"] as const;
export const LOG_LEVELS = ["info", "warn", "block", "error"] as const;
export const RUN_RESULTS = ["ok", "blocked", "error"] as const;
export const LEARNING_KINDS = ["field", "block", "tip"] as const;

/** Writes made by the signed-in user in the control app are recorded with this actor. */
export const USER_ACTOR = "user";

/** MCP token access: read-write, or read-only. A missing value means "rw". */
export const AGENT_ACCESS = ["rw", "ro"] as const;
export type AgentAccess = (typeof AGENT_ACCESS)[number];

/** The only tools a read-only token may call. */
export const READ_ONLY_TOOLS = ["profile_get", "cv_get", "answer_find", "site_get", "site_list", "job_find", "job_list", "run_get"] as const;

export function isStage(value: unknown): value is Stage {
  return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}
