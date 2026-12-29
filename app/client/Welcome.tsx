import { useEffect, useState } from "react";
import { api, type Card } from "./api";
import { menuFor, type Item } from "./ContextMenu";
import { picture, shownOf } from "./scene";
import { Badge, when } from "./ui";

/** Pictures by project and version, so that each is only drawn once. */
const pictures = new Map<string, string>();

function Preview({ card }: { card: Card }) {
  const key = `${card.id}@${card.position?.hash}`;
  const [url, setUrl] = useState(pictures.get(key));
  useEffect(() => {
    setUrl(pictures.get(key));
    if (pictures.has(key) || card.failure) return;
    let current = true;
    api.preview(card.id).then(([document, views]) => {
      const drawn = picture(shownOf(document, views));
      pictures.set(key, drawn);
      if (current) setUrl(drawn);
    }).catch(() => {});
    return () => void (current = false);
  }, [key, card.id, card.failure]);
  return <div className="preview">{url ? <img src={url} alt="" /> : <span className="dim">{url === "" ? "No parts yet" : ""}</span>}</div>;
}

type Props = {
  projects: Card[];
  creating: boolean;
  onCreating: (on: boolean) => void;
  onOpen: (id: string) => void;
  onCreate: (name: string, description: string) => void;
  menu: (card: Card) => Item[];
};

export function Welcome({ projects, creating, onCreating, onOpen, onCreate, menu }: Props) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  return (
    <div className="welcome">
      {(creating || !projects.length) && (
        <form className="card new" onSubmit={(e) => (e.preventDefault(), onCreate(name, description))}>
          <h2>New project</h2>
          <label className="field wide"><span>Name</span><input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field wide"><span>Description</span><input value={description} onChange={(e) => setDescription(e.target.value)} /></label>
          <div className="row">
            <button className="primary" disabled={!name.trim()}>Create project</button>
            {!!projects.length && <button type="button" onClick={() => onCreating(false)}>Cancel</button>}
          </div>
          <p className="dim">Each project is a git repo in your Tierra folder.</p>
        </form>
      )}
      <div className="cards">
        {projects.map((p) => (
          <button key={p.id} className="card project" aria-disabled={!!p.failure} onContextMenu={menuFor(() => menu(p))} onClick={() => !p.failure && onOpen(p.id)}>
            <Preview card={p} />
            <span className="row"><Badge name={p.name} /><strong className="cut">{p.name}</strong></span>
            <span className={p.failure ? "bad" : "dim"}>{p.failure ?? (p.description || "No description yet.")}</span>
            <span className="row dim">
              <span className="branch">{p.position?.branch ?? "older change"}</span>
              <span className="mono grow">{p.position?.hash}</span>
              {when(p.when)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
