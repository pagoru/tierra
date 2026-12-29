import { useEffect, useState } from "react";
import { api, type Spool } from "../api";

export function useSpools() {
  const [spools, setSpools] = useState<Spool[]>([]);
  const [error, setError] = useState("");
  const change = (next: Promise<Spool[]>) =>
    next.then(
      (all) => (setSpools(all), setError(""), true),
      (e) => (setError(String(e)), false),
    );
  useEffect(() => void change(api.spools()), []);
  return { spools, error, change };
}
