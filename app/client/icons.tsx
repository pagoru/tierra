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
  eye: glyph("M1.8 8s2.2-4 6.2-4 6.2 4 6.2 4-2.2 4-6.2 4-6.2-4-6.2-4ZM8 6.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z"),
  eyeOff: glyph("M1.8 8s2.2-4 6.2-4 6.2 4 6.2 4-2.2 4-6.2 4-6.2-4-6.2-4ZM3 13L13 3"),
};

/** One line that folds back over itself, like stacked printed layers. See docs/logo.md. */
export const logo = (
  <svg className="logo" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Tierra">
    <path transform="translate(0 0.25)" d="M3 19H18C20 19 21 17.9 21 16.5C21 15.1 20 14 18 14H8C6.5 14 5.5 12.9 5.5 11.5C5.5 10.1 6.5 9 8 9H15.5C17 9 18 8 18 6.75C18 5.5 17 4.5 15.5 4.5H11" />
  </svg>
);
