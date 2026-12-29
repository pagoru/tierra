/** Settings > Sync: the repository, its status, the shared projects and what both sides changed. */
import { useEffect, useState } from "react";
import type { Card } from "../api";
import { definition, keys, type Key } from "../settings/schema";
import { pin, update, useSettings } from "../settings/store";
import { cloneShared, configureSync, createSyncRepository, dismissNote, forgetProject, refreshSync, shortKey, syncNow, useSync, visibilityOf, type Note } from "./store";

export type SyncActions = {
  projects: Card[];
  onOpen: (id: string) => void;
  onBranch: (id: string, branch: string) => void;
  /** After a shared project was cloned. */
  onCloned: (id: string) => void;
  onPublish: (card: Card) => void;
};

export function SyncPanel({ projects, onOpen, onBranch, onCloned, onPublish }: SyncActions) {
  const sync = useSync();
  const settings = useSettings();
  const [typed, setTyped] = useState<string>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  /** A public repository waits for a second yes. */
  const [exposed, setExposed] = useState("");
  const address = (typed ?? sync.repository).trim();
  useEffect(() => void refreshSync(), []);

  const run = (work: () => Promise<unknown>) => {
    setWorking(true);
    setError("");
    void work().catch((e) => setError(String(e))).finally(() => setWorking(false));
  };
  const turnOn = async (repository: string) => {
    if (repository !== exposed && (await visibilityOf(repository)) === "PUBLIC") return setExposed(repository);
    setExposed("");
    setTyped(undefined);
    await configureSync(true, repository);
  };
  const busy = working || sync.busy;
  const problem = error || sync.problem;
  const local = projects.filter((p) => !p.repo);
  const pinnable = [...new Set<Key>(["printer.address", "appearance.theme", ...keys.filter((k) => settings.local.includes(k))])];

  return (
    <>
      <div className="group">
        <div className="option">
          <div className="about">
            <div className="title">Sync settings and projects</div>
            <p>Keeps your settings, spools and project list the same on your computers, through a Git repository of yours.</p>
          </div>
          <button
            className="switch"
            role="switch"
            aria-label="Sync settings and projects"
            aria-checked={sync.enabled}
            disabled={working || (!sync.enabled && !address)}
            onClick={() => run(() => (sync.enabled ? configureSync(false, sync.repository) : turnOn(address)))}
          />
        </div>
        <div className="option wide">
          <div className="about">
            <div className="title">Repository</div>
            <p>A private repository used only for this. Tierra uses your git and gh sign-in and stores no tokens.</p>
          </div>
          <div className="row">
            <input
              className="grow"
              aria-label="Repository address"
              placeholder="https://github.com/you/tierra-settings.git"
              spellCheck={false}
              value={typed ?? sync.repository}
              disabled={working || sync.enabled}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && address && run(() => turnOn(address))}
            />
            {!sync.enabled && (
              <button disabled={working} onClick={() => run(async () => turnOn(await createSyncRepository()))}>
                Create private repository on GitHub
              </button>
            )}
          </div>
          {exposed && (
            <div className="row">
              <span className="bad grow">Anyone can read this repository, including what is in your settings.</span>
              <button onClick={() => run(() => turnOn(exposed))}>Use public repository</button>
            </div>
          )}
        </div>
        {sync.enabled && (
          <div className="option">
            <div className="about" role="status">
              <div className="title">
                {busy ? "Syncing…" : problem ? "Needs attention" : sync.at ? `Up to date, ${new Date(sync.at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Waiting"}
              </div>
              <p>Pulls on start and on focus. Sends 10 seconds after a change.</p>
            </div>
            <button disabled={busy} onClick={() => void syncNow()}>Sync now</button>
          </div>
        )}
      </div>
      {problem && <p className="bad" role="alert">{problem}</p>}

      {sync.enabled && (
        <>
          <h3>Shared projects</h3>
          {!sync.projects.length && !local.length && <p className="dim">Projects with a GitHub repository show here.</p>}
          <div className="group">
            {sync.projects.map((p) => (
              <div className="option" key={p.key}>
                <div className="about">
                  <div className="title">{p.name}</div>
                  <p>{shortKey(p.key)}{!p.here && " · not on this computer"}</p>
                </div>
                <div className="row">
                  {p.here
                    ? <button onClick={() => onOpen(p.here!)}>Open</button>
                    : <button disabled={working} onClick={() => run(async () => onCloned(await cloneShared(p)))}>Clone here</button>}
                  <button title="Stop sharing on every computer" aria-label={`Stop sharing ${p.name}`} onClick={() => run(() => forgetProject(p.key))}>×</button>
                </div>
              </div>
            ))}
            {local.map((p) => (
              <div className="option" key={p.id}>
                <div className="about">
                  <div className="title">{p.name}</div>
                  <p>Local only. Other computers can’t get it.</p>
                </div>
                <button onClick={() => onPublish(p)}>Put on GitHub…</button>
              </div>
            ))}
          </div>
        </>
      )}

      {sync.notes.length > 0 && (
        <>
          <h3>Changed on two computers</h3>
          <div className="group">
            {sync.notes.map((note) => <Changed key={note.key} note={note} onBranch={onBranch} />)}
          </div>
        </>
      )}

      {sync.enabled && (
        <>
          <h3>This computer only</h3>
          <div className="group">
            {pinnable.map((key) => (
              <div className="option" key={key}>
                <div className="about">
                  <div className="title">{nameOf(key)}</div>
                  <p>{show(key, settings.used[key])}</p>
                </div>
                <div className="row">
                  <span className="dim">Only this computer</span>
                  <button
                    className="switch"
                    role="switch"
                    aria-label={`${nameOf(key)}: only this computer`}
                    aria-checked={settings.local.includes(key)}
                    onClick={() => pin(key, !settings.local.includes(key))}
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/** The settings page says "Address"; here it needs to say of what. */
const nameOf = (key: Key) => (key === "printer.address" ? "Printer address" : definition(key).label);

function show(key: Key, value: unknown) {
  const it = definition(key);
  if ((it.type === "theme" || it.type === "choice") && typeof value === "string") return it.options[value] ?? value;
  return value === "" ? "Not set" : String(value);
}

function Changed({ note, onBranch }: { note: Note; onBranch: SyncActions["onBranch"] }) {
  const key = note.kind === "setting" && (keys as string[]).includes(note.name) ? (note.name as Key) : undefined;
  const other = key ? (note.other === null ? "the default" : show(key, note.other)) : "";
  const title = key ? nameOf(key) : note.name;
  return (
    <div className="option">
      <div className="about">
        <div className="title">{title}</div>
        <p>
          {note.kind === "branch" && `Both computers changed it. The one from this computer is kept as the branch “${note.other}”.`}
          {key && `Using ${note.kept === null ? "the default" : show(key, note.kept)}. The other value was ${other}.`}
          {!key && note.kind !== "branch" && "Both computers changed it. The newer one was kept."}
        </p>
      </div>
      <div className="row">
        {key && (
          <button onClick={() => (update(key, (note.other ?? undefined) as string | undefined), void dismissNote(note.key))}>Use {other}</button>
        )}
        {note.kind === "branch" && (
          <button onClick={() => (onBranch(String(note.kept), String(note.other)), void dismissNote(note.key))}>Open it</button>
        )}
        <button onClick={() => void dismissNote(note.key)}>Dismiss</button>
      </div>
    </div>
  );
}
