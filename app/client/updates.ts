/** Updates, like Brisa's: app/cad/src/update.rs, which runs the `tierra` command. */
import { invoke } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";

export type Latest = { name: string; available: boolean; built: boolean; changes: { subject: string; when: string; new: boolean }[] };

let ready = false;
const listeners = new Set<() => void>();

export const installed = () => invoke<string>("update_installed");
export const check = (channel: string) => invoke<Latest>("update_check", { channel });
export const restart = () => invoke<void>("update_restart");
/** Also notices what the `tierra` command installed in the background. */
function look() {
  void invoke<boolean>("update_ready").then((now) => {
    if (now === ready) return;
    ready = now;
    listeners.forEach((listener) => listener());
  }, () => {});
}
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));
setInterval(look, 30_000);
window.addEventListener("focus", look);

/** The update under way, kept here so that closing the settings does not lose it. */
let running: Promise<void> | undefined;

export function start(channel: string) {
  running ??= invoke<void>("update_start", { channel }).then(look).finally(() => {
    running = undefined;
    listeners.forEach((listener) => listener());
  });
  listeners.forEach((listener) => listener());
  return running;
}
export const useUpdating = () => useSyncExternalStore(subscribe, () => running);

/** A newer version is installed and waits for a restart. */
export const useUpdateReady = () => useSyncExternalStore(subscribe, () => ready);
