const seed = "M0-6.2C1.9-3.7 3.1-1.9 3.1.2a3.1 3.1 0 0 1-6.2 0C-3.1-1.9-1.9-3.7 0-6.2Z";

/** Each commodity keeps one colour and one drawing wherever it appears. */
const LOOKS: Record<string, { hue: string; wash: string; glyph: React.ReactNode }> = {
  sesame: {
    hue: "var(--color-sesame)",
    wash: "#fbf0d8",
    glyph: (
      <>
        <path d={seed} transform="translate(12 8)" />
        <path d={seed} transform="translate(6.6 17.4) rotate(-26)" />
        <path d={seed} transform="translate(17.4 17.4) rotate(26)" />
      </>
    ),
  },
  soybeans: {
    hue: "var(--color-soybeans)",
    wash: "#def0e8",
    glyph: (
      <g transform="rotate(-38 12 12)">
        <rect x="1" y="7.2" width="22" height="9.6" rx="4.8" />
        <g fill="#def0e8">
          <circle cx="6.2" cy="12" r="2.5" />
          <circle cx="12" cy="12" r="2.5" />
          <circle cx="17.8" cy="12" r="2.5" />
        </g>
      </g>
    ),
  },
  lithium: {
    hue: "var(--color-lithium)",
    wash: "#e9e7f8",
    glyph: (
      <>
        <path d="M12 2 20 8l-3 13.5H7L4 8Z" strokeWidth="1.2" stroke="var(--color-lithium)" strokeLinejoin="round" />
        <path d="M12 2v19.5M4 8l8 4 8-4" fill="none" stroke="#e9e7f8" strokeWidth="1.3" />
      </>
    ),
  },
};
const SACK = {
  hue: "var(--color-other)",
  wash: "#e6ebe7",
  glyph: (
    <path d="M8.2 2.5h7.6l-1.5 3.6c3.6 1.9 5.9 5.4 5.9 9 0 4.2-2.7 6.4-8.2 6.4s-8.2-2.2-8.2-6.4c0-3.6 2.3-7.1 5.9-9Z" />
  ),
};
const look = (slug: string) => LOOKS[slug] ?? SACK;
export const hueOf = (slug: string) => look(slug).hue;

export function Emblem({ slug, size = 44 }: { slug: string; size?: number }) {
  const { hue, wash, glyph } = look(slug);
  return (
    <span
      className="grid shrink-0 place-items-center"
      style={{ width: size, height: size, borderRadius: size * 0.27, background: wash }}
      aria-hidden
    >
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill={hue}>
        {glyph}
      </svg>
    </span>
  );
}
