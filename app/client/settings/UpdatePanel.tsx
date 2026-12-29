/** Settings > Updates: the installed version, the newest one and what changed. */
import { useEffect, useState } from "react";
import { check, installed, restart, start, useUpdateReady, useUpdating, type Latest } from "../updates";

export function UpdatePanel({ channel }: { channel: string }) {
  const [version, setVersion] = useState("");
  const [latest, setLatest] = useState<Latest>();
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const ready = useUpdateReady();
  const updating = useUpdating();
  const run = <T,>(doing: string, work: Promise<T>) => {
    setBusy(doing);
    setProblem("");
    return work.catch((e) => void setProblem(String(e))).finally(() => setBusy(""));
  };
  const look = () => void run("Checking…", check(channel).then(setLatest));
  // Also one that was started before the settings were opened.
  useEffect(() => void (updating && run("", updating)), [updating]);
  useEffect(() => {
    void installed().then(setVersion, () => {});
    look();
  }, [channel]);
  function status() {
    if (updating) return latest && !latest.built ? `Building ${latest.name} on this computer… You can keep working.` : "Updating…";
    if (busy) return busy;
    if (ready) return "A new version is installed. Restart to use it.";
    if (!latest) return "";
    if (!latest.available) return "Up to date.";
    return `${latest.name} is available.${latest.built ? "" : " GitHub has no build of it yet."}`;
  }
  return (
    <>
      <div className="group">
        <div className="option">
          <div className="about">
            <div className="title">Installed: {version}</div>
            <p className={problem ? "bad" : undefined}>{problem || status()}</p>
          </div>
          <div className="actions">
            <button disabled={!!busy} onClick={look}>Check now</button>
            {ready ? (
              <button className="primary" onClick={() => void restart()}>Restart</button>
            ) : (
              <button className="primary" disabled={!!busy || !!updating || !latest?.available} onClick={() => void run("", start(channel))}>
                {latest?.available && !latest.built ? (updating ? "Building…" : "Build here") : "Update now"}
              </button>
            )}
          </div>
        </div>
      </div>
      {!!latest?.changes.length && (
        <>
          <h3>Recent changes</h3>
          <div className="group">
            {latest.changes.map((c) => (
              <div className={c.new ? "option modified" : "option"} key={c.subject}>
                <span>{c.subject}</span>
                <span className="dim">{c.new && "new · "}{new Date(c.when).toLocaleDateString("en-US")}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <h3>Options</h3>
    </>
  );
}
