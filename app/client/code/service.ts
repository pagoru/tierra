/** Asks the worker. It starts with the first question. */
import type { Answers, Entry } from "./check.worker";

let worker: Worker | undefined;
let last = 0;
const waiting = new Map<number, (result: unknown) => void>();

export function ask<M extends keyof Answers>(method: M, files: Record<string, string>, file: string, pos = 0, extra?: Entry): Promise<ReturnType<Answers[M]>> {
  if (!worker) {
    worker = new Worker(new URL("./check.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      waiting.get(data.id)?.(data.result);
      waiting.delete(data.id);
    };
  }
  const id = ++last;
  return new Promise((done) => {
    waiting.set(id, done as (result: unknown) => void);
    worker!.postMessage({ id, method, files, file, pos, extra });
  });
}
