import { useEffect, useState } from "react";
import { api, type Account, type Card, type Details, type Place } from "./api";
import { setting } from "./settings/store";

/** The ones that the printer takes. */
const FILAMENTS = ["PLA", "PETG", "TPU", "ABS", "ASA"];

/** As the core names a folder, so that the repo gets the same name. */
const slug = (name: string) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join("-").replace(/[^a-z0-9-]/g, "").slice(0, 60);

type Mode = "local" | "existing" | "new";

type Props = {
  /** Left out: a new project. */
  card?: Card;
  onSubmit: (details: Details, place: Place) => Promise<unknown>;
  onCancel?: () => void;
};

export function ProjectDialog({ card, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(card?.name ?? "");
  const [description, setDescription] = useState(card?.description ?? "");
  const [materials, setMaterials] = useState(() => (card?.materials.length ? card.materials : [setting("parts.material") as string]));
  const [mode, setMode] = useState<Mode>(card?.repo ? "existing" : "local");
  const [account, setAccount] = useState<Account>();
  const [failed, setFailed] = useState("");
  const [find, setFind] = useState("");
  const [picked, setPicked] = useState(card?.repo ?? "");
  /** Null: it follows the title. */
  const [repoName, setRepoName] = useState<string | null>(null);
  const [open, setOpen] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const asks = mode !== "local" && !account;
  useEffect(() => {
    if (!asks) return;
    let current = true;
    setFailed("");
    api.repos().then((a) => current && setAccount(a), (e) => current && setFailed(String(e)));
    return () => void (current = false);
  }, [asks, mode]);

  const repo = account?.repos.find((r) => r.name === picked);
  const own = mode === "existing" && !!card?.repo && picked === card.repo;
  const fresh = (repoName ?? slug(name)).trim();
  const taken = !!account?.repos.some((r) => r.name.toLowerCase() === `${account.login}/${fresh}`.toLowerCase());
  const shared = open ?? (own ? (repo?.public ?? false) : false);
  const ready = !busy && !!name.trim() && (mode === "local" || own || (mode === "existing" ? !!repo : !!fresh && !taken));
  const publishing = shared && (mode === "new" || (own && repo && !repo.public));

  const place = (): Place => {
    if (mode === "local") return { kind: card?.repo ? "local" : "keep" };
    if (mode === "new") return { kind: "new", name: fresh, public: shared };
    if (own) return repo && shared !== repo.public ? { kind: "visibility", public: shared } : { kind: "keep" };
    return { kind: "existing", repo: repo! };
  };

  const submit = () => {
    if (!ready) return;
    setBusy(true);
    setError("");
    onSubmit({ name: name.trim(), description: description.trim(), materials }, place())
      .catch((e) => setError(String(e)))
      .finally(() => setBusy(false));
  };

  const choice = <T,>(value: T, current: T, label: string, set: (v: T) => void) => (
    <button type="button" key={label} aria-pressed={value === current} onClick={() => set(value)}>{label}</button>
  );
  const visibility = <div className="choice wide">{choice(false, shared, "Private", setOpen)}{choice(true, shared, "Public", setOpen)}</div>;

  return (
    <form className="card dialog project-form new" aria-modal={onCancel ? true : undefined} onSubmit={(e) => (e.preventDefault(), submit())}>
      <h2>{card ? "Project settings" : "New project"}</h2>
      <label className="field wide"><span>Title</span><input autoFocus aria-label="Title" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field wide"><span>Description</span><textarea aria-label="Description" value={description} onChange={(e) => setDescription(e.target.value)} /></label>
      <span>Repository</span>
      <div className="choice wide">
        {choice<Mode>("local", mode, "Local only", setMode)}
        {choice<Mode>("existing", mode, "Existing repo", (m) => (setMode(m), setOpen(undefined)))}
        {choice<Mode>("new", mode, "New repo", (m) => (setMode(m), setOpen(undefined)))}
      </div>
      {mode === "local" && (card?.repo ? <p className="warn">Stops syncing. The repo stays on GitHub.</p> : <p className="dim">A git repo on this computer only.</p>)}
      {mode !== "local" && !account && <p className={failed ? "bad" : "dim"}>{failed || "Asking GitHub…"}</p>}
      {mode === "existing" && account && (
        <>
          <input aria-label="Search your repos" placeholder="Search your GitHub repos" value={find} onChange={(e) => setFind(e.target.value)} />
          <div className="repos">
            {account.repos.filter((r) => r.name.toLowerCase().includes(find.toLowerCase())).map((r) => (
              // A project that has its own history cannot move into a repo that has another.
              <button type="button" key={r.name} aria-pressed={r.name === picked} disabled={!!card && r.holds !== "nothing" && r.name !== card.repo} onClick={() => (setPicked(r.name), setOpen(undefined))}>
                <span className="grow cut">{r.name}</span>
                <span className="dim">{{ nothing: "Empty", project: "Tierra project", files: "Has other files" }[r.holds]}</span>
                <span className="chip">{r.public ? "public" : "private"}</span>
              </button>
            ))}
          </div>
          {!card && repo?.holds === "project" && <p className="dim">Its project and history are copied here, with this title.</p>}
          {!card && repo?.holds === "files" && <p className="warn">Tierra adds its files next to the ones already there.</p>}
          {own && repo && visibility}
        </>
      )}
      {mode === "new" && account && (
        <>
          <label className="field wide"><span>Repository name</span><input aria-label="Repository name" spellCheck={false} value={repoName ?? slug(name)} onChange={(e) => setRepoName(e.target.value)} /></label>
          {visibility}
          <p className={taken ? "warn" : "dim"}>{taken ? "You already have a repo with this name." : `Creates github.com/${account.login}/${fresh}`}</p>
        </>
      )}
      {publishing && <p className="warn">Anyone can see the project and its whole history.</p>}
      <span>Preferred materials</span>
      <div className="choice">
        {FILAMENTS.map((m) => (
          <button type="button" key={m} aria-pressed={materials.includes(m)} onClick={() => setMaterials((now) => (now.includes(m) ? now.filter((x) => x !== m) : [...now, m]))}>
            {m}{materials[0] === m && <span className="dim">default</span>}
          </button>
        ))}
      </div>
      <p className="dim">The first one picked is used for new parts.</p>
      {error && <p className="bad" role="alert">{error}</p>}
      <div className="row">
        <button className="primary" disabled={!ready}>{busy ? "Working…" : card ? "Save" : "Create project"}</button>
        {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
