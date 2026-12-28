/** Updates, like Brisa's: app/cad/src/update.rs, which runs the `tierra` command. */
import { invoke } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";

export type Latest = { name: string; available: boolean; changes: { subject: string; when: string; new: boolean }[] };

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
setInterval(look, 30_000);
window.addEventListener("focus", look);

export async function start(channel: string) {
  await invoke<void>("update_start", { channel });
  look();
}

/** A newer version is installed and waits for a restart. */
export const useUpdateReady = () =>
  useSyncExternalStore((listener) => (listeners.add(listener), () => void listeners.delete(listener)), () => ready);
