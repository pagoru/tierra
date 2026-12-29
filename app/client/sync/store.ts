/** When settings and projects sync, and what came of it (app/cad/src/sync.rs, docs/sync.md). */
import { invoke } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";

export type Note = { key: string; kind: "setting" | "spool" | "project" | "branch"; name: string; kept: unknown; other: unknown };
export type Shared = { key: string; name: string; here: string | null };
export type SyncState = { enabled: boolean; repository: string; at: number; notes: Note[]; projects: Shared[] };
type Synced = { updated: string[]; problem: string | null; state: SyncState };
type State = SyncState & { busy: boolean; problem: string };

let state: State = { enabled: false, repository: "", at: 0, notes: [], projects: [], busy: false, problem: "" };
const listeners = new Set<() => void>();
const after = new Set<(updated: string[]) => void>();
let ran = 0;
let soon: ReturnType<typeof setTimeout> | undefined;
let again = false;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export const refreshSync = () => invoke<SyncState>("sync_state").then(set, (e) => set({ problem: String(e) }));

export async function syncNow(): Promise<void> {
  if (state.busy) {
    again = true;
    return;
  }
  clearTimeout(soon);
  ran = Date.now();
  set({ busy: true });
  try {
    const done = await invoke<Synced>("sync_now");
    set({ ...done.state, busy: false, problem: done.problem ?? "" });
    after.forEach((run) => run(done.updated));
  } catch (e) {
    set({ busy: false, problem: String(e) });
  }
  if (again) {
    again = false;
    await syncNow();
  }
}

/** A little after the last change, so that a few changes are sent together. */
export function syncSoon() {
  if (!state.enabled) return;
  clearTimeout(soon);
  soon = setTimeout(() => void syncNow(), 10_000);
}

export async function startSync() {
  window.addEventListener("focus", () => state.enabled && Date.now() - ran > 5 * 60_000 && void syncNow());
  await refreshSync();
  if (state.enabled) await syncNow();
}

/** Calls `run` after each sync, with the projects that got changes. */
export function onSynced(run: (updated: string[]) => void) {
  after.add(run);
  return () => void after.delete(run);
}

export const useSync = () =>
  useSyncExternalStore((listener) => (listeners.add(listener), () => void listeners.delete(listener)), () => state);

export async function configureSync(enabled: boolean, repository: string) {
  await invoke("sync_configure", { enabled, repository });
  await refreshSync();
  if (enabled) await syncNow();
}

export const dismissNote = (key: string) => invoke("sync_dismiss", { key }).then(refreshSync);
export const forgetProject = (key: string) => invoke("sync_forget", { key }).then(refreshSync).then(syncSoon);
export const cloneShared = (shared: Shared) => invoke<string>("sync_clone", { key: shared.key, name: shared.name });
export const createSyncRepository = () => invoke<string>("sync_create_repository");
export const visibilityOf = (repository: string) => invoke<string | null>("sync_visibility", { repository });

/** `github.com/owner/name` as `owner/name`. */
export const shortKey = (key: string) => key.replace(/^github\.com\//, "");
