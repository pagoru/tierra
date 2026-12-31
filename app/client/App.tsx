import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type Area, type Card, type Command, type Details, type Picture, type Place, type ScriptAction, type Snapshot } from "./api";
import { Assembly } from "./Assembly";
import { askText, askYes, ContextMenu, type Item as MenuItem } from "./ContextMenu";
import { Design } from "./Design";
import { Filament } from "./filament/Filament";
import { VersionTree, type Tree } from "./VersionTree";
import { Issues } from "./Issues";
import { ViewsContext, type Ask, type ScriptViews } from "./Overlay";
import { Print } from "./Print";
import { PrinterCard } from "./printer/PrinterCard";
import { PrinterPage } from "./printer/PrinterPage";
import { SetupDialog } from "./printer/SetupDialog";
import { usePrinter } from "./printer/store";
import { ProjectDialog } from "./ProjectDialog";
import { Scripting } from "./Scripting";
import { Search, useDoubleShift, type Item } from "./Search";
import { Params, ScriptsMenu, type Start } from "./Scripts";
import { shownOf } from "./scene";
import { definition, keys } from "./settings/schema";
import { Settings } from "./settings/Settings";
import { reload as reloadSettings, update } from "./settings/store";
import { StepBar } from "./StepBar";
import { onSynced, refreshSync, syncSoon } from "./sync/store";
import { TABS, TitleBar, WelcomeBar, type Tab } from "./TitleBar";
import { View3D } from "./View3D";
import { Welcome } from "./Welcome";

export type Act = (change: Command) => Promise<boolean>;

export function App() {
  const [projects, setProjects] = useState<Card[]>([]);
  const [open, setOpen] = useState<Snapshot>();
  const [creating, setCreating] = useState(false);
  /** The project whose settings are open. */
  const [editing, setEditing] = useState<Card>();
  const [tab, setTab] = useState<Tab>("Design");
  const [sketching, setSketching] = useState(false);
  /** The version tree, when it is open. */
  const [tree, setTree] = useState<Tree>();
  const [error, setError] = useState("");
  /** The settings page that is open, if any. */
  const [preferences, setPreferences] = useState<string>();
  const [searching, setSearching] = useState(false);
  /** The printer's page, over what is open. */
  const [atPrinter, setAtPrinter] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [issues, setIssues] = useState(false);
  const [filament, setFilament] = useState(false);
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
  const addImage = useCallback((image: Picture, data: string) => step((now) => api.addImage(now!.id, now!.position.hash, image, data)), [step]);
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
      feature: async (part, index, file, values) => {
        const done = await step((now) => api.scriptFeature(now!.id, now!.position.hash, part, index, file, values));
        if (done) setAsking(undefined);
        return done;
      },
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

  useEffect(() => onSynced((updated) => {
    void reload();
    void reloadSettings();
    const now = latest.current;
    if (now && updated.includes(now.id)) void step(() => api.open(now.id));
  }), [reload, step]);

  /** An open sketch would be thrown away. */
  const showTree = (at?: string) => !sketching && setTree((now) => ({ full: now?.full ?? false, at }));
  const goTab = (next: Tab) => {
    setAtPrinter(false);
    setTree(undefined);
    setTab(next);
  };

  const enter = (id: string) =>
    (setAtPrinter(false), void step(() => api.open(id)).then((done) => {
      if (!done) return;
      goTab("Design");
      setCreating(false);
      void reload();
    }));
  const home = (create: boolean) => {
    setAtPrinter(false);
    show(undefined);
    setAsking(undefined);
    setNote("");
    setTree(undefined);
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

  const cloned = (id: string) => {
    void reload().then(refreshSync);
    setPreferences(undefined);
    enter(id);
  };

  /** Renaming a project that is not open goes through it all the same: one commit in its repo. */
  const rename = (card: Card) =>
    void askText("Project name", card.name).then((name) => {
      if (name === undefined || name === card.name || !card.position) return;
      const command: Command = { do: "describe", name, description: card.description };
      const hash = card.position.hash;
      const done = latest.current?.id === card.id ? act(command) : api.run(card.id, hash, command).then(() => true, (e) => (setError(String(e)), false));
      void done.then(reload);
    });
  /** Also after a failure: a part of the change may have been made. */
  const configure = (card: Card, details: Details, place: Place) =>
    api.configure(card.id, details, place).finally(() => {
      void reload();
      syncSoon();
      if (latest.current?.id === card.id) void step(() => api.open(card.id));
    });
  const projectMenu = (card: Card): MenuItem[] => {
    const broken = !!card.failure;
    const here = open?.id === card.id;
    const failed = (e: unknown) => setError(String(e));
    return [
      { heading: card.name },
      ...(here ? [] : [{ label: "Open", disabled: broken, run: () => enter(card.id) }]),
      { label: "Rename…", disabled: broken, run: () => rename(card) },
      { label: "Project settings…", disabled: broken, run: () => setEditing(card) },
      "-",
      { label: "Duplicate", disabled: broken, run: () => void api.duplicate(card.id).then(() => (setNote(`Duplicated ${card.name}`), reload()), failed) },
      { label: "Open folder", run: () => void api.openFolder(card.id).catch(failed) },
      { label: "Copy folder path", run: () => void api.copyText(card.path) },
      "-",
      {
        label: "Delete…",
        danger: true,
        run: () =>
          void askYes(`Move “${card.name}” to the trash?`, "Move to trash").then(
            (yes) => yes && void api.delete(card.id).then(() => (here ? home(false) : reload()), failed),
          ),
      },
    ];
  };

  /** All that the search finds, made when it opens. */
  const items = (): Item[] => [
    ...projects.map((p) => ({ kind: "Projects", name: p.name, detail: p.description, run: () => enter(p.id) })),
    ...(open?.document.parts ?? []).map((p) => ({ kind: "Parts", name: p.name, detail: p.material, run: () => (goTab("Design"), setGoto({ part: p.id })) })),
    { kind: "Actions", name: "New project", run: () => home(true) },
    { kind: "Actions", name: "Filament", run: () => setFilament(true) },
    { kind: "Actions", name: "Report a problem or an idea", run: () => setIssues(true) },
    ...(open
      ? [
          { kind: "Actions", name: "All projects", run: () => home(false) },
          ...TABS.map((t) => ({ kind: "Actions", name: `Go to ${t}`, run: () => goTab(t) })),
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
            onTab={goTab}
            onTree={() => showTree()}
            onHome={() => home(false)}
            onNew={() => home(true)}
            onProject={enter}
            projectMenu={projectMenu}
            onBranch={(name) => void step((now) => api.switch(now!.id, name))}
            onNewBranch={(name) => void step((now) => api.branch(now!.id, name))}
            onSettings={() => setPreferences("appearance")}
            onFilament={() => setFilament(true)}
            onSearch={() => setSearching(true)}
            onIssues={() => setIssues((v) => !v)}
            onPrinter={() => setAtPrinter(true)}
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
          {tab !== "Scripting" && (
            <StepBar
              key={`steps of ${open.id}`}
              open={open}
              tab={tab}
              busy={sketching}
              onRoll={roll}
              onChange={openChange}
              onTag={(name) => step((now) => api.tag(now!.id, now!.position.hash, name))}
              onTagAt={(hash, name) => void step((now) => api.tagAt(now!.id, hash, name))}
              onBranchAt={(hash, name) => void step((now) => api.branchAt(now!.id, hash, name))}
              onBranchFrom={(tag) => void step((now) => api.branchFrom(now!.id, tag))}
              tree={!!tree}
              onTree={(at) => (tree && !at ? setTree(undefined) : showTree(at))}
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
          <ViewsContext.Provider value={views}>
            <div className="withIssues">
                <main key={open.id}>
                  {tree ? (
                    <VersionTree
                      open={open}
                      tree={tree}
                      onTree={setTree}
                      onVersion={openChange}
                      onBranch={(name) => void step((now) => api.switch(now!.id, name))}
                      onNewBranch={(hash, name) => step((now) => api.branchAt(now!.id, hash, name))}
                      onRestore={(hash) => void step((now) => api.restore(now!.id, now!.position.hash, hash))}
                      onError={setError}
                    />
                  ) : (
                    <>
                      {tab === "Design" && <Design addImage={addImage} open={open} act={act} goto={goto} onSketching={setSketching} start={start} onNote={setNote} onError={setError} />}
                    {tab === "Scripting" && (
                      <Viewing open={open}>
                        <Scripting open={open} onError={setError} onSave={(name, text) => step((now) => api.writeScript(now!.id, now!.position.hash, name, text))} />
                      </Viewing>
                    )}
                    {tab === "Assembly" && <Assembly open={open} act={act} onError={setError} />}
                    {tab === "Print" && <Viewing open={open}><Print open={open} onSaved={() => void step((now) => api.open(now!.id))} onError={setError} /></Viewing>}
                    </>
                  )}
                </main>
              {issues && <Issues where={{ tab, project: open.document.name }} onClose={() => setIssues(false)} />}
              </div>
            </ViewsContext.Provider>
          </>
        ) : (
          <>
            <WelcomeBar onNew={() => setCreating(true)} onFilament={() => setFilament(true)} onSettings={() => setPreferences("appearance")} onSearch={() => setSearching(true)} onIssues={() => setIssues((v) => !v)} />
            <div className="withIssues">
            <main>
              <Welcome
                top={<StartPrinter onOpen={() => setAtPrinter(true)} onSetup={() => setConnecting(true)} onError={setError} />}
                menu={projectMenu}
                projects={projects}
                creating={creating}
                onCreating={setCreating}
                onOpen={enter}
                onCloned={cloned}
                onError={setError}
                onCreate={(details, place) => api.create(details, place).then((id) => (syncSoon(), enter(id)))}
              />
            </main>
          {issues && <Issues where={{ tab: "Projects" }} onClose={() => setIssues(false)} />}
          </div>
        </>
      )}
      {atPrinter && <PrinterPage from={open?.document.name ?? "Projects"} onBack={() => setAtPrinter(false)} onSetup={() => setConnecting(true)} onError={setError} />}
      {connecting && <SetupDialog onClose={() => setConnecting(false)} />}
      <ContextMenu />
      {editing && (
        <div className="shade" onMouseDown={(e) => e.target === e.currentTarget && setEditing(undefined)} onKeyDown={(e) => e.key === "Escape" && setEditing(undefined)}>
          <ProjectDialog card={editing} onSubmit={(details, place) => configure(editing, details, place).then(() => setEditing(undefined))} onCancel={() => setEditing(undefined)} />
        </div>
      )}
      {preferences && (
        <Settings
          start={preferences}
          onClose={() => setPreferences(undefined)}
          sync={{
            projects,
            onOpen: (id) => (setPreferences(undefined), enter(id)),
            onBranch: (id, branch) => {
              setPreferences(undefined);
              void step(async () => api.switch((await api.open(id)).id, branch)).then((done) => done && goTab("Design"));
            },
            onCloned: cloned,
            onPublish: (card) => (setPreferences(undefined), setEditing(card)),
          }}
        />
      )}
      {filament && <Filament onClose={() => setFilament(false)} />}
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

function StartPrinter(on: { onOpen: () => void; onSetup: () => void; onError: (why: string) => void }) {
  return <PrinterCard printer={usePrinter()} {...on} />;
}

function Viewing({ open, children }: { open: Snapshot; children: React.ReactNode }) {
  const shown = useMemo(() => shownOf(open.document, open.parts), [open]);
  return (
    <>
      <View3D shown={shown} onPick={() => {}} />
      {children}
    </>
  );
}
