import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type Area, type Card, type Command, type ScriptAction, type Snapshot } from "./api";
import { Assembly } from "./Assembly";
import { Code } from "./Code";
import { Design } from "./Design";
import { History } from "./History";
import { ViewsContext, type Ask, type ScriptViews } from "./Overlay";
import { Print } from "./Print";
import { Search, useDoubleShift, type Item } from "./Search";
import { Params, ScriptsMenu, type Start } from "./Scripts";
import { shownOf } from "./scene";
import { definition, keys } from "./settings/schema";
import { Settings } from "./settings/Settings";
import { update } from "./settings/store";
import { StepBar } from "./StepBar";
import { TABS, TitleBar, WelcomeBar, type Tab } from "./TitleBar";
import { View3D } from "./View3D";
import { Welcome } from "./Welcome";

export type Act = (change: Command) => Promise<boolean>;

export function App() {
  const [projects, setProjects] = useState<Card[]>([]);
  const [open, setOpen] = useState<Snapshot>();
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<Tab>("Design");
  const [sketching, setSketching] = useState(false);
  const [error, setError] = useState("");
  /** The settings page that is open, if any. */
  const [preferences, setPreferences] = useState<string>();
  const [searching, setSearching] = useState(false);
  const [goto, setGoto] = useState<{ part: string }>();
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState<Ask>();
  /** Of script views, by project and file. */
  const [states, setStates] = useState<Record<string, Record<string, unknown>>>({});
  const [hidden, setHidden] = useState(new Set<string>());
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
  const roll = useCallback((area: Area, to: number) => void step((now) => api.roll(now!.id, now!.position.hash, area, to)), [step]);

  const runScript = useCallback(
    async (file: string, action: ScriptAction, part: string | undefined, values: Record<string, string>) => {
      const done = await step(async (now) => {
        const ran = await api.runScript(now!.id, now!.position.hash, { file, path: action.path, values, part: part ?? null });
        setNote(ran.messages.join(" · "));
        return ran.snapshot;
      });
      if (done) setAsking(undefined);
      return done;
    },
    [step],
  );
  const start: Start = useCallback(
    (file, action, part) => {
      if (action.params.length) setAsking({ action, run: (values) => runScript(file, action, part, values) });
      else void runScript(file, action, part, {});
    },
    [runScript],
  );

  const openId = open?.id;
  const views: ScriptViews | undefined = useMemo(() => {
    if (!openId) return;
    const mine = states[openId] ?? {};
    return {
      id: openId,
      hash: open!.position.hash,
      tab: tab.toLowerCase(),
      states: mine,
      hidden,
      ask: setAsking,
      onError: setError,
      send: async (view, path, value, values, part) => {
        let next: unknown;
        const done = await step(async (now) => {
          const happened = await api.viewEvent(now!.id, now!.position.hash, { file: view.file, path, value, values, part, state: view.state });
          next = happened.state;
          setNote(happened.messages.join(" · "));
          return happened.snapshot ?? now!;
        });
        if (done) {
          setStates((all) => ({ ...all, [openId]: { ...all[openId], [view.file]: next } }));
          setAsking(undefined);
        }
        return done;
      },
    };
  }, [openId, open?.position.hash, tab, states, hidden, step]);

  const enter = (id: string) =>
    void step(() => api.open(id)).then((done) => {
      if (!done) return;
      setTab("Design");
      setCreating(false);
      void reload();
    });
  const home = (create: boolean) => {
    show(undefined);
    setAsking(undefined);
    setNote("");
    setCreating(create);
    setError("");
    void reload();
  };

  const area = open && !sketching && (tab === "Design" ? "design" : tab === "Assembly" ? "assembly" : undefined);
  useEffect(() => {
    if (!area) return;
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      const pressed = e.key.toLowerCase();
      if (typing || document.querySelector("[aria-modal]") || !(e.ctrlKey || e.metaKey) || (pressed !== "z" && pressed !== "y")) return;
      e.preventDefault();
      const way = pressed === "y" || e.shiftKey ? "forward" : "back";
      if (latest.current?.[area][way] == null) return;
      // Read again when its turn comes, so that keys pressed quickly each take one step.
      void step(async (now) => {
        const to = now![area][way];
        return to === null ? now! : api.roll(now!.id, now!.position.hash, area, to);
      });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [area, step]);

  const here = open?.tags.find((t) => t.hash === open.position.hash);
  const openChange = (hash: string) => void step((now) => api.openVersion(now!.id, hash));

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
          ...(area
            ? (["back", "forward"] as const).flatMap((way) => {
                const to = open[area][way];
                return to === null ? [] : [{ kind: "Actions", name: way === "back" ? "Roll back" : "Go forward", run: () => roll(area, to) }];
              })
            : []),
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
            onSettings={() => setPreferences("appearance")}
            onSearch={() => setSearching(true)}
            scripts={(close) => (
              <ScriptsMenu
                open={open}
                start={start}
                close={close}
                onNote={setNote}
                onError={setError}
                hidden={hidden}
                onToggle={(file) => setHidden((all) => {
                  const next = new Set(all);
                  if (!next.delete(file)) next.add(file);
                  return next;
                })}
              />
            )}
          />
          {tab !== "History" && tab !== "Code" && (
            <StepBar
              key={`steps of ${open.id}`}
              open={open}
              tab={tab}
              busy={sketching}
              onRoll={roll}
              onChange={openChange}
              onTag={(name) => step((now) => api.tag(now!.id, now!.position.hash, name))}
              onBranchFrom={(tag) => void step((now) => api.branchFrom(now!.id, tag))}
            />
          )}
          {!open.position.branch && (
            <div className="notice card">
              <span className="grow">
                {here ? `You opened version ${here.name}. It never changes: if you edit something, a new branch starts from it.` : "You went back to an earlier change. If you edit something, a new branch starts here, so nothing is lost."}
              </span>
              {open.branches.includes("main") && <button onClick={() => void step((now) => api.switch(now!.id, "main"))}>Back to main</button>}
            </div>
          )}
<<<<<<< HEAD
          <ViewsContext.Provider value={views}>
            <main key={open.id}>
              {tab === "Design" && <Design open={open} act={act} goto={goto} onSketching={setSketching} start={start} onError={setError} />}
              {tab === "Code" && (
                <Code open={open} onError={setError} onSave={(name, text) => step((now) => api.writeScript(now!.id, now!.position.hash, name, text))} />
              )}
              {tab === "Assembly" && <Assembly open={open} act={act} />}
              {tab === "Print" && <Viewing open={open}><Print open={open} onSaved={() => void step((now) => api.open(now!.id))} onError={setError} /></Viewing>}
              {tab === "History" && (
                <Viewing open={open}>
                  <History
                    open={open}
                    onVersion={openChange}
                    onNewBranch={(name) => void step((now) => api.branch(now!.id, name))}
                  />
                </Viewing>
              )}
            </main>
          </ViewsContext.Provider>
=======
          <main key={open.id}>
            {tab === "Design" && <Design open={open} act={act} goto={goto} onSketching={setSketching} start={start} onError={setError} />}
            {tab === "Code" && (
              <Code open={open} onError={setError} onSave={(name, text) => step((now) => api.writeScript(now!.id, now!.position.hash, name, text))} />
            )}
            {tab === "Assembly" && <Assembly open={open} act={act} />}
            {tab === "Print" && <Viewing open={open}><Print open={open} onSaved={() => void step((now) => api.open(now!.id))} onError={setError} /></Viewing>}
            {tab === "History" && (
              <Viewing open={open}>
                <History
                  open={open}
                  onVersion={openChange}
                  onNewBranch={(name) => void step((now) => api.branch(now!.id, name))}
                />
              </Viewing>
            )}
          </main>
>>>>>>> origin/master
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
      {asking && (
        <Params action={asking.action} onCancel={() => setAsking(undefined)} onRun={asking.run} />
      )}
      {note && !error && (
        <div className="toast note" role="status">
          <span>{note}</span>
          <button onClick={() => setNote("")}>Dismiss</button>
        </div>
      )}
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
