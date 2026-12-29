import type { Spool } from "../api";

export const PLASTICS = ["PLA", "PETG", "TPU", "ABS", "ASA"];
export const SIZES = [250, 500, 1000, 2000, 3000];
/** Percent left from which a spool counts as low. */
export const LOW = 10;

/** Approximate grams of common empty 1 kg spools. The field can be typed over. */
export const TARES: [name: string, grams: number, cardboard: boolean][] = [
  ["Prusament", 201, false],
  ["Bambu reusable", 250, false],
  ["eSUN plastic", 220, false],
  ["eSUN cardboard", 170, true],
  ["SUNLU plastic", 133, false],
  ["Overture cardboard", 162, true],
  ["Polymaker cardboard", 142, true],
  ["Generic plastic", 220, false],
  ["Generic cardboard", 150, true],
];

export const used = (s: Spool) => s.used.reduce((sum, u) => sum + u.grams, 0);
export const left = (s: Spool) => Math.max(0, s.scale - s.tare - used(s));
export const percent = (s: Spool) => Math.min(100, Math.round((left(s) / s.net) * 100));
export const size = (grams: number) => (grams < 1000 ? `${grams} g` : `${grams / 1000} kg`);
