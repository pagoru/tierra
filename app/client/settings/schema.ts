/** Every setting, in one place, like Brisa's. The dialog and the defaults come from this list. */
export const pages = [
  { id: "appearance", label: "Appearance" },
  { id: "parts", label: "Parts" },
] as const;

type Base = { label: string; description: string };
export type Definition =
  | (Base & { type: "boolean"; default: boolean })
  | (Base & { type: "number"; default: number; min: number; max: number; unit: string })
  | (Base & { type: "theme"; default: string; options: Record<string, string> })
  | (Base & { type: "material"; default: string });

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
  "parts.material": { type: "material", label: "Material of new parts", default: "PLA", description: "Each part can still be changed." },
} satisfies Record<string, Definition>;

export type Key = keyof typeof settings;
export type Values = { "appearance.theme": string; "appearance.cornerRadius": number; "appearance.glow": boolean; "parts.material": string };

export const keys = Object.keys(settings) as Key[];
export const definition = (key: Key): Definition => settings[key];

/** A value from the file, which anyone can edit, or the default when it does not fit. */
export function checked(key: Key, value: unknown): string | number | boolean {
  const it = definition(key);
  switch (it.type) {
    case "boolean": return typeof value === "boolean" ? value : it.default;
    case "number": return typeof value === "number" ? Math.min(it.max, Math.max(it.min, value)) : it.default;
    case "theme": return typeof value === "string" && Object.hasOwn(it.options, value) ? value : it.default;
    case "material": return typeof value === "string" ? value : it.default;
  }
}
