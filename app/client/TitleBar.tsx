/** The header, laid out like Brisa's: logo, project, branch, last change, tabs, window buttons. */
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useState, type ReactNode } from "react";
import type { Card, Snapshot } from "./api";
import { menuFor, type Item } from "./ContextMenu";
import { PrinterChip } from "./printer/PrinterChip";
import { restart, useUpdateReady } from "./updates";
import { icons, logo } from "./icons";
import { keys, MAC } from "./keys";
import { Badge, Dropdown } from "./ui";

export const TABS = ["Design", "Assembly", "Print", "Scripting"] as const;
export type Tab = (typeof TABS)[number];

function WindowControls() {
  const w = getCurrentWindow();
  // macOS draws its own, at the left.
  if (MAC) return null;
  return (
    <>
      <button title="Minimize" aria-label="Minimize" onClick={() => w.minimize()}>{icons.minimize}</button>
      <button title="Maximize" aria-label="Maximize" onClick={() => w.toggleMaximize()}>{icons.maximize}</button>
      <button title="Close" aria-label="Close" onClick={() => w.close()}>{icons.close}</button>
    </>
  );
}

/** What both title bars end with, before the window buttons. */
function Tools({ onFilament, onSearch, onSettings, onIssues }: { onFilament: () => void; onSearch: () => void; onSettings: () => void; onIssues: () => void }) {
  const updated = useUpdateReady();
  return (
    <>
      {updated && <button className="updated" title="A new version is installed" onClick={() => void restart()}>Updated, restart to apply</button>}
      <button title="Filament" aria-label="Filament" onClick={onFilament}>{icons.spool}</button>
      <button title="Report a problem or an idea" aria-label="Issues" onClick={onIssues}>{icons.bug}</button>
      <button title="Search (Shift Shift)" aria-label="Search" onClick={onSearch}>{icons.search}</button>
      <button title={keys("Settings (Ctrl+,)")} aria-label="Settings" onClick={onSettings}>{icons.settings}</button>
    </>
  );
}

export function WelcomeBar({ onNew, ...tools }: { onNew: () => void; onFilament: () => void; onSearch: () => void; onSettings: () => void; onIssues: () => void }) {
  return (
    <header className="titlebar" data-tauri-drag-region>
      {logo}
      <strong>Tierra</strong>
      <div className="location" data-tauri-drag-region />
      <button onClick={onNew}>{icons.plus}New project</button>
      <Tools {...tools} />
      <WindowControls />
    </header>
  );
}

type Props = {
  open: Snapshot;
  projects: Card[];
  tab: Tab;
  onTab: (tab: Tab) => void;
  onTree: () => void;
  onHome: () => void;
  onNew: () => void;
  onProject: (id: string) => void;
  onBranch: (name: string) => void;
  onNewBranch: (name: string) => void;
  onFilament: () => void;
  onSearch: () => void;
  onSettings: () => void;
  onIssues: () => void;
  onPrinter: () => void;
  scripts: (close: () => void) => ReactNode;
  projectMenu: (card: Card) => Item[];
};

export function TitleBar({ open, projects, tab, ...on }: Props) {
  const { position, document, versions } = open;
  const last = versions.find((v) => v.hash === position.hash);
  return (
    <header className="titlebar" data-tauri-drag-region>
      {logo}
      <div onContextMenu={menuFor(() => projects.filter((p) => p.id === open.id).flatMap(on.projectMenu))}>
      <Dropdown title={open.path} label={<><Badge name={document.name} /><strong className="label">{document.name}</strong>{icons.down}</>}>
        {(close) => (
          <>
            <button role="menuitem" onClick={on.onHome}>{icons.folder}All projects</button>
            <button role="menuitem" onClick={on.onNew}>{icons.plus}New project</button>
            <div className="separator" />
            <div className="heading">Projects</div>
            {projects.map((p) => (
              <button role="menuitem" key={p.id} onContextMenu={menuFor(() => on.projectMenu(p))} className={p.id === open.id ? "on" : ""} onClick={() => (close(), p.id !== open.id && on.onProject(p.id))}>
                <Badge name={p.name} />
                <span className="grow">{p.name}</span>
                <span className="dim">{p.id === open.id ? "current" : p.position?.branch ?? "older change"}</span>
              </button>
            ))}
          </>
        )}
      </Dropdown>
      </div>
      <Dropdown title="Git branch" label={<>{icons.branch}<span className="label">{position.branch ?? last?.tags[0] ?? "older change"}</span>{icons.down}</>}>
        {(close) => (
          <>
            <button role="menuitem" onClick={() => (close(), on.onTree())}>Version tree</button>
            <div className="separator" />
            <div className="heading">Branches</div>
            {open.branches.map((b) => (
              <button role="menuitem" key={b} className={b === position.branch ? "on" : ""} onClick={() => (close(), b !== position.branch && on.onBranch(b))}>
                {icons.branch}
                <span className="grow">{b}</span>
                {b === position.branch && <span className="dim">current</span>}
              </button>
            ))}
            <div className="separator" />
            <NewBranch onCreate={(name) => (close(), on.onNewBranch(name))} />
          </>
        )}
      </Dropdown>
      <div className="location" data-tauri-drag-region title={last?.message}>
        {last?.message} <span className="mono">[{position.hash}]</span>
      </div>
      <nav role="tablist">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={t === tab} onClick={() => on.onTab(t)}>{t}</button>)}
      </nav>
      <Dropdown right title="Scripts" label={<>Scripts{icons.down}</>}>{on.scripts}</Dropdown>
      <PrinterChip onOpen={on.onPrinter} />
      <Tools onFilament={on.onFilament} onSearch={on.onSearch} onSettings={on.onSettings} onIssues={on.onIssues} />
      <WindowControls />
    </header>
  );
}

export function NewBranch({ onCreate }: { onCreate: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form className="inline" onSubmit={(e) => (e.preventDefault(), onCreate(name.trim()), setName(""))}>
      <input aria-label="New branch name" placeholder="new-branch" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} />
      <button disabled={!name.trim()}>Create</button>
    </form>
  );
}
