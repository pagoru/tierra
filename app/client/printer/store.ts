/** Asks the printer how it is, for as long as something on screen shows it. */
import { useEffect, useState, useSyncExternalStore } from "react";
import { setting, useSettings } from "../settings/store";
import { printerApi, type Status, type Toolpath } from "./api";

export type Printer = {
  address: string;
  status?: Status;
  /** Why there is no answer. */
  error: string;
  /** When it last answered. */
  seen?: number;
};

let state: Printer = { address: "", error: "" };
const listeners = new Set<() => void>();
/** How often each thing on screen wants to know, in ms. */
const wants: number[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let asking = false;

function set(next: Printer) {
  state = next;
  listeners.forEach((listener) => listener());
}

export async function ask() {
  clearTimeout(timer);
  const address = setting("printer.address").trim();
  if (address !== state.address) set({ address, error: "" });
  if (address && !asking) {
    asking = true;
    try {
      const status = await printerApi.status(address);
      if (address === state.address) set({ address, status, error: "", seen: Date.now() });
    } catch (e) {
      if (address === state.address) set({ address, error: String(e), seen: state.seen });
    }
    asking = false;
  }
  clearTimeout(timer);
  // Without an answer there is no hurry.
  if (wants.length) timer = setTimeout(ask, state.error ? 5000 : Math.min(...wants));
}

/** `every` is how fresh this part of the window needs it, in ms. */
export function usePrinter(every = 3000): Printer {
  const address = useSettings().used["printer.address"].trim();
  useEffect(() => {
    wants.push(every);
    void ask();
    return () => {
      wants.splice(wants.indexOf(every), 1);
      if (!wants.length) clearTimeout(timer);
    };
  }, [every, address]);
  const now = useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => state);
  return now.address === address ? now : { address, error: "" };
}

/** The last file that was read, which can be large. */
let read: { key: string; path: Promise<Toolpath> } | undefined;

/** The moves of the file being printed. */
export function useToolpath({ address, status }: Printer) {
  const file = status && status.state !== "ready" ? status.file : "";
  // A finished file that is printed again may have changed on the printer.
  const fresh = status?.state === "finished" ? "done" : "now";
  const [path, setPath] = useState<{ file: string; value?: Toolpath; error?: string }>({ file: "" });
  useEffect(() => {
    if (!file) return;
    const key = `${address}/${file}`;
    if (read?.key !== key) read = { key, path: printerApi.toolpath(address, file) };
    let current = true;
    read.path.then(
      (value) => current && setPath({ file, value }),
      (e) => ((read = undefined), current && setPath({ file, error: String(e) })),
    );
    return () => void (current = false);
  }, [address, file]);
  useEffect(() => {
    if (fresh === "done") return () => void (read = undefined);
  }, [fresh]);
  return path.file === file && file ? path : { file };
}
