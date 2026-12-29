/** Every setting, in one place, like Brisa's. The dialog and the defaults come from this list. */
export const pages = [
  { id: "appearance", label: "Appearance" },
  { id: "units", label: "Units" },
  { id: "parts", label: "Parts" },
  { id: "printer", label: "Printer" },
  { id: "issues", label: "Issues" },
  { id: "update", label: "Updates" },
  { id: "sync", label: "Sync" },
] as const;

type Base = { label: string; description: string };
export type Definition =
  | (Base & { type: "boolean"; default: boolean })
  | (Base & { type: "number"; default: number; min: number; max: number; unit: string })
  /** `#rrggbb`, or nothing where the default follows the theme. */
  | (Base & { type: "color"; default: string })
  | (Base & { type: "theme"; default: string; options: Record<string, string> })
  | (Base & { type: "material"; default: string })
  | (Base & { type: "text"; default: string; placeholder: string })
  | (Base & { type: "choice"; default: string; options: Record<string, string> });

export const settings = {
  "appearance.theme": {
    type: "theme", label: "Theme", default: "darcula", description: "Colors of the whole window.",
    options: { darcula: "Islands Darcula", dark: "Islands Dark", light: "Islands Light" },
  },
  "appearance.cornerRadius": {
    type: "number", label: "Corner radius", default: 8, min: 0, max: 14, unit: "px",
    description: "Roundness of the window, cards, buttons and menus.",
  },
  "appearance.glow": { type: "boolean", label: "Glow", default: true, description: "Green colors behind the header and between the cards." },
  "appearance.accent": { type: "color", label: "Accent color", default: "#3a9d5d", description: "Buttons, selection and what is picked." },
  "appearance.glowColor": { type: "color", label: "Glow color", default: "", description: "The colors behind the window." },
  "appearance.glowStrength": { type: "number", label: "Glow strength", default: 55, min: 0, max: 100, unit: "%", description: "How strong the glow is." },
  "appearance.viewColor": { type: "color", label: "3D background", default: "", description: "Behind the model." },
  "appearance.panelOpacity": { type: "number", label: "Panel opacity", default: 62, min: 20, max: 100, unit: "%", description: "Lower shows more of the model through the panels." },
  "appearance.panelBlur": { type: "number", label: "Panel blur", default: 18, min: 0, max: 40, unit: "px", description: "Blur behind the panels." },
  "appearance.tilt": { type: "boolean", label: "Tilt-shift", default: true, description: "Blurs the top and bottom of the 3D view." },
  "appearance.tiltSize": { type: "number", label: "Tilt-shift size", default: 15, min: 0, max: 40, unit: "%", description: "How far the blur reaches into the view." },
  "appearance.tiltBlur": { type: "number", label: "Tilt-shift blur", default: 4, min: 0, max: 14, unit: "px", description: "How soft the blurred bands are." },
  "units.length": {
    type: "choice", label: "Length", default: "mm", description: "Sizes and positions.",
    options: { mm: "Millimeters", cm: "Centimeters", m: "Meters", in: "Inches", ft: "Feet" },
  },
  "units.angle": {
    type: "choice", label: "Angle", default: "degrees", options: { degrees: "Degrees", radians: "Radians" },
    description: "No tool takes an angle yet.",
  },
  "units.circles": {
    type: "choice", label: "Circles", default: "diameter", options: { diameter: "Diameter", radius: "Radius" },
    description: "How circles and holes are measured.",
  },
  "units.mass": { type: "choice", label: "Mass", default: "g", options: { g: "Grams", oz: "Ounces" }, description: "Weight of parts." },
  "units.temperature": {
    type: "choice", label: "Temperature", default: "celsius", options: { celsius: "Celsius", fahrenheit: "Fahrenheit" },
    description: "How the printer's temperatures are shown.",
  },
  "units.decimals": {
    type: "choice", label: "Decimals", default: "3", options: { "0": "0", "1": "0.1", "2": "0.01", "3": "0.001" },
    description: "Precision of the numbers shown. Larger units get more places.",
  },
  "parts.material": { type: "material", label: "Material of new parts", default: "PLA", description: "Each part can still be changed." },
  "printer.address": {
    type: "text", label: "Address", default: "", placeholder: "192.168.1.40",
    description: "The computer that runs Klipper and Moonraker. Empty: no printer.",
  },
  "issues.autoFetch": {
    type: "choice", label: "Auto fetch", default: "5", options: { off: "Off", "1": "Every minute", "5": "Every 5 minutes", "15": "Every 15 minutes", "30": "Every 30 minutes" },
    description: "Gets new issues while the Issues panel is open. Off: only the refresh button does.",
  },
  "update.auto": {
    type: "boolean", label: "Update automatically", default: true,
    description: "When Tierra opens, it gets a newer version in the background. You restart when you like.",
  },
  "update.channel": {
    type: "choice", label: "Channel", default: "stable", options: { stable: "Stable", canary: "Canary" },
    description: "Stable gets releases. Canary gets every change.",
  },
} satisfies Record<string, Definition>;

export type Key = keyof typeof settings;
export type Values = { "appearance.theme": string; "appearance.cornerRadius": number; "appearance.glow": boolean; "appearance.accent": string; "appearance.glowColor": string; "appearance.glowStrength": number; "appearance.viewColor": string; "appearance.panelOpacity": number; "appearance.panelBlur": number; "appearance.tilt": boolean; "appearance.tiltSize": number; "appearance.tiltBlur": number; "units.length": string; "units.angle": string; "units.circles": string; "units.mass": string; "units.temperature": string; "units.decimals": string; "parts.material": string; "printer.address": string; "issues.autoFetch": string; "update.auto": boolean; "update.channel": string };

export const keys = Object.keys(settings) as Key[];
export const definition = (key: Key): Definition => settings[key];

/** A value from the file, which anyone can edit, or the default when it does not fit. */
export function checked(key: Key, value: unknown): string | number | boolean {
  const it = definition(key);
  switch (it.type) {
    case "color": return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : it.default;
    case "boolean": return typeof value === "boolean" ? value : it.default;
    case "number": return typeof value === "number" ? Math.min(it.max, Math.max(it.min, value)) : it.default;
    case "theme": case "choice": return typeof value === "string" && Object.hasOwn(it.options, value) ? value : it.default;
    case "material": case "text": return typeof value === "string" ? value : it.default;
  }
}
