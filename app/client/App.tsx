import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type Card, type Command, type Snapshot } from "./api";
import { Design } from "./Design";
import { History } from "./History";
import { Print } from "./Print";
import { Search, useDoubleShift, type Item } from "./Search";
import { shownOf } from "./scene";
import { definition, keys } from "./settings/schema";
import { Settings } from "./settings/Settings";
import { update } from "./settings/store";
import { TABS, TitleBar, WelcomeBar, type Tab } from "./TitleBar";
import { View3D } from "./View3D";
import { Welcome } from "./Welcome";

export type Act = (change: Command) => Promise<boolean>;

export function App() {
  const [projects, setProjects] = useState<Card[]>([]);
  const [open, setOpen] = useState<Snapshot>();
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<Tab>("Design");
  const [error, setError] = useState("");
  /** The settings page that is open, if any. */
  const [preferences, setPreferences] = useState<string>();
  const [searching, setSearching] = useState(false);
  const [goto, setGoto] = useState<{ part: string }>();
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
        setPreferences("appearance");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  useDoubleShift(() => !preferences && setSearching(true));

  /** All that the search finds, made when it opens. */
  const items = (): Item[] => [
    ...projects.map((p) => ({ kind: "Projects", name: p.name, detail: p.description, run: () => enter(p.id) })),
    ...(open?.document.parts ?? []).map((p) => ({ kind: "Parts", name: p.name, detail: p.material, run: () => (setTab("Design"), setGoto({ part: p.id })) })),
    { kind: "Actions", name: "New project", run: () => home(true) },
    ...(open
      ? [
          { kind: "Actions", name: "All projects", run: () => home(false) },
          ...TABS.map((t) => ({ kind: "Actions", name: `Go to ${t}`, run: () => setTab(t) })),
          ...(open.undo ? [{ kind: "Actions", name: "Undo", detail: open.undo, run: undo }] : []),
        ]
      : []),
    ...Object.entries({ darcula: "Islands Darcula", dark: "Islands Dark", light: "Islands Light" }).map(([id, name]) => (
      { kind: "Actions", name: `Theme: ${name}`, run: () => update("appearance.theme", id) })),
    { kind: "Actions", name: "Check for updates", run: () => setPreferences("update") },
    ...keys.map((k) => ({ kind: "Settings", name: definition(k).label, detail: definition(k).description, run: () => setPreferences(k.split(".")[0]) })),
  ];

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
            onSettings={() => setPreferences("appearance")}
            onSearch={() => setSearching(true)}
          />
          <main key={open.id}>
            {tab === "Design" && <Design open={open} act={act} goto={goto} />}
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
          <WelcomeBar onNew={() => setCreating(true)} onSettings={() => setPreferences("appearance")} onSearch={() => setSearching(true)} />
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
      {preferences && <Settings start={preferences} onClose={() => setPreferences(undefined)} />}
      {searching && <Search items={items()} onClose={() => setSearching(false)} />}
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
