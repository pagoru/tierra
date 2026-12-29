/** The settings in use. Changes show at once and are then saved, one commit each (app/cad/src/settings.rs). */
import { invoke } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";
import { syncSoon } from "../sync/store";
import { checked, keys, type Key, type Values } from "./schema";

/** What the core sends. `values` is settings.json as it is, with what other versions added. */
type Stored = { path: string; hash: string | null; values: Record<string, unknown>; local: string[] };
export type State = Stored & { used: Values; error: string };

const usedOf = (values: Record<string, unknown>) => Object.fromEntries(keys.map((k) => [k, checked(k, values[k])])) as Values;

let state: State = { path: "", hash: null, values: {}, local: [], used: usedOf({}), error: "" };
const listeners = new Set<() => void>();
/** Changes not saved yet: a slider sends many, and only the last one becomes a commit. */
const waiting = new Map<Key, ReturnType<typeof setTimeout>>();

function apply(values: Values) {
  const root = document.documentElement;
  root.dataset.theme = values["appearance.theme"];
  root.dataset.glow = String(values["appearance.glow"]);
  root.style.setProperty("--radius", `${values["appearance.cornerRadius"]}px`);
}

function set(next: Partial<State>) {
  state = { ...state, ...next };
  state.used = usedOf(state.values);
  apply(state.used);
  listeners.forEach((listener) => listener());
}

/** What was saved, without undoing changes that are still waiting. */
function saved(stored: Stored) {
  const values = { ...stored.values };
  for (const key of waiting.keys()) {
    if (key in state.values) values[key] = state.values[key];
    else delete values[key];
  }
  set({ ...stored, values, error: "" });
}

const failed = (e: unknown) => set({ error: String(e) });

export const reload = () => invoke<Stored>("settings").then(saved, failed);

export async function loadSettings() {
  apply(state.used);
  // Picks up edits made by hand.
  window.addEventListener("focus", () => void reload());
  await reload();
}

/** Sets one setting, or puts it back to its default with `undefined`. */
export function update(key: Key, value: string | number | boolean | undefined) {
  const values = { ...state.values };
  if (value === undefined) delete values[key];
  else values[key] = value;
  clearTimeout(waiting.get(key));
  waiting.set(key, setTimeout(() => {
    waiting.delete(key);
    void invoke<Stored>("set_setting", { key, value }).then((stored) => (saved(stored), syncSoon()), (e) => void reload().then(() => failed(e)));
  }, 300));
  set({ values });
}

/** Keeps a setting for this computer only, or goes back to the shared value. */
export const pin = (key: Key, on: boolean) =>
  void invoke<Stored>("set_local_setting", { key, value: on ? state.used[key] : null }).then((stored) => (saved(stored), syncSoon()), failed);

export const setting = <K extends Key>(key: K): Values[K] => state.used[key];

export const useSettings = () =>
  useSyncExternalStore((listener) => (listeners.add(listener), () => void listeners.delete(listener)), () => state);
