/** As in Brisa: ⌘ on macOS where Linux has Ctrl. */
export const MAC = navigator.userAgent.includes("Mac");

/** Writes a shortcut for this system: "Ctrl+Shift+Z" is ⇧⌘Z on macOS. */
export function keys(text: string) {
  if (!MAC) return text;
  return text.replace("Ctrl+Shift+", "⇧⌘").replace("Ctrl+", "⌘").replace("hold Ctrl", "hold ⌘");
}
