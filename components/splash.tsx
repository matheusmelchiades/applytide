import { Mark, Wordmark } from "./brand";

/** Full-screen brand splash, used while the session and language load. */
export function Splash({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="splash" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="icon">
        <Mark size={84} animated />
      </div>
      <div className="name">
        <Wordmark width={220} animated />
      </div>
    </div>
  );
}
