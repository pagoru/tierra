/** The camera on the printer's computer: one picture after another. */
import { useEffect, useRef, useState } from "react";
import { printerApi } from "./api";

export function Camera({ address, small = false }: { address: string; small?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [picture, setPicture] = useState<string | null>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout>;
    const next = () =>
      printerApi.camera(address).then(
        (url) => {
          if (!current) return;
          setPicture(url);
          setError("");
          timer = setTimeout(next, url ? 300 : 10000);
        },
        (e) => {
          if (!current) return;
          setError(String(e));
          timer = setTimeout(next, 5000);
        },
      );
    void next();
    return () => ((current = false), clearTimeout(timer));
  }, [address]);
  const full = () => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen());
  return (
    <div className="stage card camera" ref={box}>
      {picture && !error && <img src={picture} alt="Camera" />}
      {picture && !error && <span className="live"><i className="led bad" />Live</span>}
      {(error || !picture) && <span className="none dim">{error || (picture === null ? "No camera. Add one in Moonraker to see it here." : "Connecting to the camera…")}</span>}
      {!small && picture && !error && <button className="caption end" onClick={full}>Full screen</button>}
    </div>
  );
}
