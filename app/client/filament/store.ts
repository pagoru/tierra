import { useEffect, useState } from "react";
import { api, type Spool } from "../api";
import { onSynced, syncSoon } from "../sync/store";

export function useSpools() {
  const [spools, setSpools] = useState<Spool[]>([]);
  const [error, setError] = useState("");
  const change = (next: Promise<Spool[]>) =>
    next.then(
      (all) => (setSpools(all), setError(""), true),
      (e) => (setError(String(e)), false),
    );
  useEffect(() => {
    void change(api.spools());
    return onSynced(() => void change(api.spools()));
  }, []);
  /** A change that was made here, which also goes to the other computers. */
  const made = (next: Promise<Spool[]>) => change(next).then((done) => (done && syncSoon(), done));
  return { spools, error, change: made };
}
