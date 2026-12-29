/** Where the printer is. It is asked once before the address is kept. */
import { useState } from "react";
import { setting, update } from "../settings/store";
import { printerApi } from "./api";

export function SetupDialog({ onClose }: { onClose: () => void }) {
  const [address, setAddress] = useState(setting("printer.address"));
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const keep = () => (update("printer.address", address.trim() || undefined), onClose());
  const connect = () => {
    if (!address.trim()) return keep();
    setAsking(true);
    printerApi.status(address.trim()).then(keep, (e) => (setError(String(e)), setAsking(false)));
  };
  return (
    <div className="shade" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onClose())}>
      <form className="card dialog" role="dialog" aria-label="Printer" onSubmit={(e) => (e.preventDefault(), connect())}>
        <h2>Printer</h2>
        <label className="field wide">
          <span>Address</span>
          <span className="input"><input autoFocus spellCheck={false} placeholder="192.168.1.40" value={address} onChange={(e) => (setAddress(e.target.value), setError(""))} /></span>
        </label>
        <p className="dim">The computer that runs Klipper and Moonraker, such as a Raspberry Pi.</p>
        {error && <p className="bad" role="alert">{error}</p>}
        <div className="row">
          <button className="primary" disabled={asking}>{asking ? "Connecting…" : "Connect"}</button>
          {error && <button type="button" onClick={keep}>Save anyway</button>}
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
