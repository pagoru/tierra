/** Updates, like Brisa's. The core's side of these commands is not written yet. */
import { invoke } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";

export type Latest = { name: string; available: boolean; changes: { subject: string; when: number; new: boolean }[] };

let ready = false;
const listeners = new Set<() => void>();

export const installed = () => invoke<string>("update_installed");
export const check = (channel: string) => invoke<Latest>("update_check", { channel });
export const restart = () => invoke<void>("update_restart");
export async function start(channel: string) {
  await invoke<void>("update_start", { channel });
  ready = true;
  listeners.forEach((listener) => listener());
}

/** A newer version is installed and waits for a restart. */
export const useUpdateReady = () =>
  useSyncExternalStore((listener) => (listeners.add(listener), () => void listeners.delete(listener)), () => ready);
