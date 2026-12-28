import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type Card, type Command, type Snapshot } from "./api";
import { Design } from "./Design";
import { History } from "./History";
import { Print } from "./Print";
import { shownOf } from "./scene";
import { Settings } from "./settings/Settings";
import { TitleBar, WelcomeBar, type Tab } from "./TitleBar";
import { View3D } from "./View3D";
import { Welcome } from "./Welcome";

export type Act = (change: Command) => Promise<boolean>;

export function App() {
  const [projects, setProjects] = useState<Card[]>([]);
  const [open, setOpen] = useState<Snapshot>();
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<Tab>("Design");
  const [error, setError] = useState("");
  const [preferences, setPreferences] = useState(false);
  const latest = useRef<Snapshot>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const show = (next: Snapshot | undefined) => {
    latest.current = next;
    setOpen(next);
  };
  const reload = useCallback(() => api.projects().then(setProjects, (e) => setError(String(e))), []);
  useEffect(() => void reload(), [reload]);

  /** One after another, so that a quick second change starts from the result of the first. */
  const step = useCallback((run: (now: Snapshot | undefined) => Promise<Snapshot>) => {
    const next = queue.current.then(async () => {
      try {
        show(await run(latest.current));
        setError("");
        return true;
      } catch (e) {
        setError(String(e));
        return false;
      }
    });
    queue.current = next;
    return next;
  }, []);
  const act: Act = useCallback((command) => step((now) => api.run(now!.id, now!.position.hash, command)), [step]);
  const undo = useCallback(() => void step((now) => api.undo(now!.id)), [step]);

  const enter = (id: string) =>
    void step(() => api.open(id)).then((done) => {
      if (!done) return;
      setTab("Design");
      setCreating(false);
      void reload();
    });
  const home = (create: boolean) => {
    show(undefined);
    setCreating(create);
    setError("");
    void reload();
  };

  const opened = !!open;
  useEffect(() => {
    if (!opened) return;
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !document.querySelector("[aria-modal]") && e.key.toLowerCase() === "z" && !typing && latest.current?.undo) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [opened, undo]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        setPreferences(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  return (
    <div className="app">
      {open ? (
        <>
          <TitleBar
            open={open}
            projects={projects}
            tab={tab}
            onTab={setTab}
            onHome={() => home(false)}
            onNew={() => home(true)}
            onProject={enter}
            onBranch={(name) => void step((now) => api.switch(now!.id, name))}
            onNewBranch={(name) => void step((now) => api.branch(now!.id, name))}
            onUndo={undo}
            onSettings={() => setPreferences(true)}
          />
          <main key={open.id}>
            {tab === "Design" && <Design open={open} act={act} />}
            {tab === "Assembly" && (
              <Viewing open={open}>
                <aside className="side right card">
                  <h2>Assembly</h2>
                  <p className="dim">Not built yet. Mates, exploded view and the assembly line come after the part tools. For now each part has a position in the Design tab.</p>
                </aside>
              </Viewing>
            )}
            {tab === "Print" && <Viewing open={open}><Print open={open} onError={setError} /></Viewing>}
            {tab === "History" && (
              <Viewing open={open}>
                <History
                  open={open}
                  onVersion={(hash) => void step((now) => api.openVersion(now!.id, hash))}
                  onNewBranch={(name) => void step((now) => api.branch(now!.id, name))}
                />
              </Viewing>
            )}
          </main>
        </>
      ) : (
        <>
          <WelcomeBar onNew={() => setCreating(true)} onSettings={() => setPreferences(true)} />
          <main>
            <Welcome
              projects={projects}
              creating={creating}
              onCreating={setCreating}
              onOpen={enter}
              onCreate={(name, description) => void api.create(name, description).then(enter, (e) => setError(String(e)))}
            />
          </main>
        </>
      )}
      {preferences && <Settings onClose={() => setPreferences(false)} />}
      {error && (
        <div className="toast" role="alert">
          <span>{error}</span>
          <button onClick={() => setError("")}>Dismiss</button>
        </div>
      )}
    </div>
  );
}

function Viewing({ open, children }: { open: Snapshot; children: React.ReactNode }) {
  const shown = useMemo(() => shownOf(open.document, open.parts), [open]);
  return (
    <>
      <View3D shown={shown} onPick={() => {}} hint="Drag to orbit, right-drag to pan, scroll to zoom." />
      {children}
    </>
  );
}
