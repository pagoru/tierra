/** Tierra's stand-in: the keys at the foot of the completion dialog, with no search progress. */
export function keysHint() {
  const dom = document.createElement("span");
  dom.className = "cp-keys";
  const key = (text: string) => Object.assign(document.createElement("kbd"), { textContent: text });
  dom.append(key("Tab"), " accept · ", key("↑"), key("↓"), " move · ", key("Esc"), " close");
  return dom;
}

export const progressDom = (_: unknown) => document.createElement("span");
