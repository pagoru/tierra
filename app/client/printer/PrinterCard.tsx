/** The printer at a glance: on the start screen and at the top of its page. */
import { askYes } from "../ContextMenu";
import { useUnits } from "../units";
import { printerApi, type Control, type State, type Status } from "./api";
import { ask, type Printer } from "./store";

export const STATES: Record<State, string> = {
  ready: "Ready",
  heating: "Heating",
  printing: "Printing",
  paused: "Paused",
  finished: "Finished",
  attention: "Needs attention",
};
export const TONES: Record<State, string> = { ready: "ok", heating: "busy", printing: "busy", paused: "busy", finished: "ok", attention: "bad" };

export function span(seconds: number) {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Whether there is a print to show: its file, how far it is, and its moves. */
export const printing = (status?: Status) => !!status?.file && status.state !== "ready";

export const headline = ({ status, error }: Printer) =>
  status
    ? `Prusa MINI+: ${STATES[status.state]}${printing(status) ? ` ${Math.floor(status.progress * 100)}%` : ""}${status.left === null ? "" : `, ${span(status.left)} left`}`
    : `Prusa MINI+: ${error ? "Offline" : "Connecting…"}`;

function detail(status: Status) {
  if (status.message) return status.message;
  switch (status.state) {
    case "heating": return "Warming up";
    case "finished": return `Done in ${span(status.printed)}. Remove the part.`;
    case "attention": return "Check the printer.";
    default: {
      const left = status.left === null ? "" : `, ${span(status.left)} left, done around ${new Date(Date.now() + status.left * 1000).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
      return `${status.state === "paused" ? "Paused at " : ""}${span(status.printed)}${status.state === "paused" ? "" : " printed"}${left}`;
    }
  }
}

type Props = {
  printer: Printer;
  /** Left out on the printer's own page. */
  onOpen?: () => void;
  onSetup: () => void;
  onError: (why: string) => void;
};

export function PrinterCard({ printer, onOpen, onSetup, onError }: Props) {
  const { address, status, error, seen } = printer;
  const temperature = useUnits().temperature;
  const send = (control: Control) => void printerApi.control(address, control).then(ask, (e) => onError(String(e)));
  if (!address)
    return (
      <div className="card printer">
        <span className="who"><strong>No printer yet</strong><span className="dim">Add your Prusa MINI+ to see it here.</span></span>
        <span className="grow" />
        <button className="primary" onClick={onSetup}>Set up printer</button>
      </div>
    );
  const stop = () => void askYes("Stop this print? It cannot be resumed.", "Stop print").then((yes) => yes && send("cancel"));
  const heat = (name: string, [now, target]: [number, number]) => (
    <span className="temp">
      <span className="dim">{name}</span>
      <span><strong>{temperature(now)}</strong>{target > 0 && <span className="dim"> / {temperature(target)}</span>}</span>
    </span>
  );
  const percent = Math.floor((status?.progress ?? 0) * 100);
  return (
    <div
      className={onOpen ? "card printer link" : "card printer"}
      role={onOpen && "button"}
      tabIndex={onOpen && 0}
      aria-label={onOpen && "Open the printer"}
      onClick={(e) => !(e.target as HTMLElement).closest("button") && onOpen?.()}
      onKeyDown={(e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && onOpen?.()}
    >
      <span className="who">
        <strong>Prusa MINI+</strong>
        <span className="row"><i className={`led ${status ? TONES[status.state] : ""}`} />{status ? STATES[status.state] : error ? "Offline" : "Connecting…"}</span>
      </span>
      {status ? (
        <>
          {heat("Nozzle", status.nozzle)}
          {heat("Bed", status.bed)}
          {printing(status) ? (
            <span className="job">
              <span className="row between"><strong className="cut">{status.file}</strong><span>{percent}%</span></span>
              <span className="printbar" role="progressbar" aria-valuenow={percent}><i style={{ width: `${percent}%` }} /></span>
              <span className="dim cut">{detail(status)}</span>
            </span>
          ) : (
            <span className="job dim">{status.message || "Nothing printing."}</span>
          )}
          <span className="row">
            {(status.state === "printing" || status.state === "heating") && <button onClick={() => send("pause")}>Pause</button>}
            {status.state === "paused" && <button className="primary" onClick={() => send("resume")}>Resume</button>}
            {["printing", "heating", "paused"].includes(status.state) && <button className="bad" onClick={stop}>Stop</button>}
            {status.state === "finished" && <button onClick={() => send("clear")}>Clear</button>}
          </span>
        </>
      ) : (
        <>
          <span className="grow dim cut" title={error}>
            {error && `No answer from ${address}.${seen ? ` Last seen ${span((Date.now() - seen) / 1000)} ago.` : ""}`}
          </span>
          {error && <button onClick={() => void ask()}>Retry</button>}
          {error && <button onClick={onSetup}>Edit</button>}
        </>
      )}
    </div>
  );
}
