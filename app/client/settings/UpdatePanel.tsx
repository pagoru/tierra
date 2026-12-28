/** Settings > Updates: the installed version, the newest one and what changed. */
import { useEffect, useState } from "react";
import { check, installed, restart, start, useUpdateReady, type Latest } from "../updates";

export function UpdatePanel({ channel }: { channel: string }) {
  const [version, setVersion] = useState("");
  const [latest, setLatest] = useState<Latest>();
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const ready = useUpdateReady();
  const run = <T,>(doing: string, work: Promise<T>) => {
    setBusy(doing);
    setProblem("");
    return work.catch((e) => void setProblem(String(e))).finally(() => setBusy(""));
  };
  const look = () => void run("Checking…", check(channel).then(setLatest));
  useEffect(() => {
    void installed().then(setVersion, () => {});
    look();
  }, [channel]);
  return (
    <>
      <div className="group">
        <div className="option">
          <div className="about">
            <div className="title">Installed: {version}</div>
            <p className={problem ? "bad" : undefined}>
              {problem || busy || (ready ? "A new version is installed. Restart to use it." : !latest ? "" : latest.available ? `${latest.name} is available.` : "Up to date.")}
            </p>
          </div>
          <button disabled={!!busy} onClick={look}>Check now</button>
          {ready
            ? <button className="primary" onClick={() => void restart()}>Restart</button>
            : <button className="primary" disabled={!!busy || !latest?.available} onClick={() => void run("Updating…", start(channel))}>Update now</button>}
        </div>
      </div>
      {!!latest?.changes.length && (
        <>
          <h3>Recent changes</h3>
          <div className="group">
            {latest.changes.map((c) => (
              <div className={c.new ? "option modified" : "option"} key={c.subject}>
                <span>{c.subject}</span>
                <span className="dim">{c.new && "new · "}{new Date(c.when * 1000).toLocaleDateString("en-US")}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <h3>Options</h3>
    </>
  );
}
