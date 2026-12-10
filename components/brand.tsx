import { MARK_ACCENT, MARK_LIGHT, WORD_LETTERS, WORD_SWASH } from "./brand-paths";

type Props = { size?: number; animated?: boolean; className?: string };

export function Mark({ size = 64, animated = false, className }: Props) {
  return (
    <svg viewBox="0 0 256 256" width={size} height={size} aria-hidden="true" className={className} style={{ display: "block", overflow: "visible" }}>
      <path className={animated ? "draw w1" : undefined} pathLength={1} d={MARK_LIGHT} fill="none" stroke="#E8EDF1" strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" />
      <path className={animated ? "draw w2" : undefined} pathLength={1} d={MARK_ACCENT} fill="none" stroke="#F4A259" strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ width = 176, animated = false, className }: Props & { width?: number }) {
  const height = Math.round((width * 128) / 467.3);
  return (
    <svg viewBox="0 -84 467.3 128" width={width} height={height} aria-hidden="true" className={className} style={{ display: "block", overflow: "visible" }}>
      <path className={animated ? "draw nw" : undefined} pathLength={1} d={WORD_SWASH} fill="none" stroke="#F4A259" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <g transform="translate(12,0)">
        <path d={WORD_LETTERS} fill="#E8EDF1" />
      </g>
    </svg>
  );
}
