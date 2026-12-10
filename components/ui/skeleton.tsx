/** Placeholder while a page's data streams in. */
export function PageSkeleton({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="col" style={{ gap: 24 }}>
      <span className="sr-only">{label}</span>
      <div className="skel" style={{ width: 120, height: 10 }} />
      <div className="skel" style={{ width: "min(520px, 90%)", height: 34 }} />
      <div className="grid">
        <div className="col">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skel" style={{ height: 120, borderRadius: 12 }} />
          ))}
        </div>
        <div className="col">
          <div className="skel" style={{ height: 220, borderRadius: 12 }} />
        </div>
      </div>
    </div>
  );
}
