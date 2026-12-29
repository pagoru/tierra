/** Drawn like Brisa's: 16 x 16, one line. */
const glyph = (d: string) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

export const icons = {
  down: glyph("M5 6.5l3 3 3-3"),
  branch: glyph("M5 5.3v5.4M5 2.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM5 10.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM11 4.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM11 6.8c0 2.6-6 1.4-6 3.9"),
  back: glyph("M6 3L2.5 6.5 6 10M2.5 6.5H10a3.5 3.5 0 0 1 0 7H7"),
  forward: glyph("M10 3l3.5 3.5L10 10M13.5 6.5H6a3.5 3.5 0 0 0 0 7h3"),
  tag: glyph("M2.5 2.5h5l6 6-5 5-6-6zM5.3 5.3h.01"),
  plus: glyph("M8 3.5v9M3.5 8h9"),
  folder: glyph("M2 4.5h4l1.5 1.5H14v7H2z"),
  minimize: glyph("M3.5 8h9"),
  maximize: glyph("M4 4h8v8H4z"),
  close: glyph("M4 4l8 8M12 4l-8 8"),
  settings: glyph("M6.32 3.40L6.63 1.54A6.6 6.6 0 0 1 9.37 1.54L9.68 3.40A4.9 4.9 0 0 1 11.15 4.25L11.15 4.25L12.90 3.58A6.6 6.6 0 0 1 14.28 5.96L12.83 7.15A4.9 4.9 0 0 1 12.83 8.85L12.83 8.85L14.28 10.04A6.6 6.6 0 0 1 12.90 12.42L11.15 11.75A4.9 4.9 0 0 1 9.68 12.60L9.68 12.60L9.37 14.46A6.6 6.6 0 0 1 6.63 14.46L6.32 12.60A4.9 4.9 0 0 1 4.85 11.75L4.85 11.75L3.10 12.42A6.6 6.6 0 0 1 1.72 10.04L3.17 8.85A4.9 4.9 0 0 1 3.17 7.15L3.17 7.15L1.72 5.96A6.6 6.6 0 0 1 3.10 3.58L4.85 4.25A4.9 4.9 0 0 1 6.32 3.40ZM8 5.8a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 1 0 0-4.4Z"),
  refresh: glyph("M13.5 8a5.5 5.5 0 1 1-1.6-3.9M12.2 1.8v2.6H9.6"),
  bug: glyph("M5 9a3 3 0 0 1 6 0v1.5a3 3 0 0 1-6 0ZM6.1 6.5V5.3a1.9 1.9 0 0 1 3.8 0v1.2M6.6 3.7L5.4 2.2M9.4 3.7l1.2-1.5M8 9.2v4.3M5 9.8H2.2M11 9.8h2.8M5.3 7.6C3.9 7.3 3.1 6.4 3.1 5.2M10.7 7.6c1.4-.3 2.2-1.2 2.2-2.4M5.4 11.8c-1.5.3-2.3 1.2-2.3 2.4M10.6 11.8c1.5.3 2.3 1.2 2.3 2.4"),
  search: glyph("M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM10.3 10.3L13.5 13.5"),
  spool: glyph("M3 1.5v13M13 1.5v13M3 4h10M3 12h10M6 4l-1.5 8M9.5 4L8 12M13 4l-1.5 8"),
  eye: glyph("M1.8 8s2.2-4 6.2-4 6.2 4 6.2 4-2.2 4-6.2 4-6.2-4-6.2-4ZM8 6.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z"),
  eyeOff: glyph("M1.8 8s2.2-4 6.2-4 6.2 4 6.2 4-2.2 4-6.2 4-6.2-4-6.2-4ZM3 13L13 3"),
};

/** One line that folds back over itself, like stacked printed layers. See docs/logo.md. */
export const logo = (
  <svg className="logo" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Tierra">
    <path transform="translate(0 0.25)" d="M3 19H18C20 19 21 17.9 21 16.5C21 15.1 20 14 18 14H8C6.5 14 5.5 12.9 5.5 11.5C5.5 10.1 6.5 9 8 9H15.5C17 9 18 8 18 6.75C18 5.5 17 4.5 15.5 4.5H11" />
  </svg>
);
