/** Three sacks, one of them missing: the job Prudent does, in one mark. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 24) / 32} viewBox="0 0 32 24" aria-hidden>
      <rect x="1" y="13" width="14" height="10" rx="4" fill="var(--sack-in)" />
      <rect x="17" y="13" width="14" height="10" rx="4" fill="var(--sack-in)" />
      <rect
        x="9.9"
        y="1.9"
        width="12.2"
        height="8.2"
        rx="3.2"
        fill="none"
        stroke="var(--color-sun)"
        strokeWidth="1.8"
        strokeDasharray="3.1 2.3"
      />
    </svg>
  );
}

export function Brand({ note }: { note?: string }) {
  return (
    <span className="flex items-center gap-3">
      <Mark />
      <span className="grid">
        <span className="text-[1.0625rem] leading-tight font-[680] tracking-[-0.01em] [font-stretch:110%]">
          Prudent
        </span>
        {note && <span className="text-[0.8125rem] leading-tight opacity-75">{note}</span>}
      </span>
    </span>
  );
}
