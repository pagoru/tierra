/** Lengths are saved in mm and masses in grams. Settings > Units only changes how they are shown and typed. */
import { useSettings } from "./settings/store";
import type { Values } from "./settings/schema";

const MM = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 } as const;
type Unit = keyof typeof MM;

const rounded = (value: number, digits: number) => value.toLocaleString("en-US", { maximumFractionDigits: digits, useGrouping: false });
const grouped = (value: number, digits: number) => value.toLocaleString("en-US", { maximumFractionDigits: digits });
/** A plain number, or arithmetic without names. */
const plain = (text: string) => /^-?(\d+\.?\d*|\.\d+)$/.test(text);

/** "1/2" or "40 + 2": undefined for anything else. The window's security rules do not allow `Function`. */
export function arithmetic(text: string): number | undefined {
  const tokens = text.match(/\d+\.?\d*|\.\d+|\S/g) ?? [];
  let at = 0;
  const single = (): number => {
    const token = tokens[at++];
    if (token === "-") return -single();
    if (token !== "(") return token && plain(token) ? Number(token) : NaN;
    const value = sum();
    return tokens[at++] === ")" ? value : NaN;
  };
  const product = () => {
    let value = single();
    while (tokens[at] === "*" || tokens[at] === "/") value = tokens[at++] === "*" ? value * single() : value / single();
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (tokens[at] === "+" || tokens[at] === "-") value = tokens[at++] === "+" ? value + product() : value - product();
    return value;
  };
  const value = sum();
  return at === tokens.length && Number.isFinite(value) ? value : undefined;
}

export function units(used: Values) {
  const unit = used["units.length"] as Unit;
  const digits = Number(used["units.decimals"]);
  // Larger units need more places for the same precision.
  const places = digits + { mm: 0, cm: 1, m: 3, in: 1, ft: 2 }[unit];
  const radius = used["units.circles"] === "radius";
  const ounces = used["units.mass"] === "oz";
  const factor = MM[unit];

  const bare = (mm: number) => rounded(mm / factor, places);
  const length = (mm: number) => `${grouped(mm / factor, places)} ${unit}`;

  /** A saved value as a field shows it. Formulas stay as typed: their numbers are mm. */
  const show = (value: string) => (unit !== "mm" && plain(value) ? bare(Number(value)) : value);

  /** What to save for typed text. "1/2 in" works in any unit; a bare number is in the chosen one. */
  const read = (text: string) => {
    const [, sum, typed] = /^(.*?)\s*(mm|cm|m|in|ft)?$/.exec(text.trim())!;
    const value = arithmetic(sum!);
    if (value === undefined || (!typed && unit === "mm")) return text.trim();
    return String(Math.round(value * MM[(typed as Unit | undefined) ?? unit] * 1e6) / 1e6);
  };

  /** A saved diameter, as the radius or the diameter that the person asked to see. */
  const circle = (diameter: string) => {
    const doubled = /^2 \* \((.*)\)$/.exec(diameter)?.[1];
    const half = doubled ?? (plain(diameter) ? String(Number(diameter) / 2) : undefined);
    // A formula that is not a doubled one stays a diameter.
    if (!radius || half === undefined) return { label: "Diameter", value: show(diameter), save: read };
    const save = (text: string) => {
      const value = read(text);
      return plain(value) ? String(Number(value) * 2) : `2 * (${value})`;
    };
    return { label: "Radius", value: show(half), save };
  };

  return {
    unit,
    /** How many mm one of the unit is. */
    factor,
    show,
    read,
    circle,
    length,
    /** A value with its unit, for lists. A formula is in mm. */
    typed: (value: string) => (plain(value) ? length(Number(value)) : `${value} mm`),
    round: (value: string) => {
      const c = circle(value);
      const sign = c.label === "Radius" ? "R" : "⌀";
      return plain(value) ? `${sign} ${length(Number(value) / (c.label === "Radius" ? 2 : 1))}` : `${sign} ${c.value} mm`;
    },
    size: (mm: number[]) => `${mm.map((n) => grouped(n / factor, places)).join(" × ")} ${unit}`,
    volume: (mm3: number) => `${grouped(mm3 / factor ** 3, places + (unit === "mm" ? 0 : unit === "cm" ? 1 : 3))} ${unit}³`,
    mass: (grams: number) => (ounces ? `${grouped(grams / 28.349523125, digits)} oz` : `${grouped(grams, Math.min(digits, 2))} g`),
    /** A temperature given in Celsius, in the chosen unit. */
    temperature: (celsius: number) => (used["units.temperature"] === "fahrenheit" ? `${Math.round(celsius * 1.8 + 32)} °F` : `${Math.round(celsius)} °C`),
    /** A script's dimension without a text of its own says "12 mm". */
    label: (text: string) => (/^-?[\d.]+ mm$/.test(text) ? length(parseFloat(text)) : text),
    /** What a drawing snaps to, in mm: 1 mm, or 1/16 of an inch. */
    snap: unit === "in" || unit === "ft" ? MM.in / 16 : 1,
    snapName: unit === "in" || unit === "ft" ? "1/16 in" : "1 mm",
    /** Grid spacing in mm, for a drawing that shows `reach` mm from the middle. */
    grid: (reach: number) => (unit === "in" || unit === "ft" ? MM.in : 10) * (reach > 300 ? 10 : 1),
  };
}

export const useUnits = () => units(useSettings().used);
