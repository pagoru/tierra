import { useEffect, useState } from "react";
import { api, type Card, type Details, type Place } from "./api";
import { menuFor, type Item } from "./ContextMenu";
import { ProjectDialog } from "./ProjectDialog";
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
  /** Shown above the projects. */
  top: React.ReactNode;
  projects: Card[];
  creating: boolean;
  onCreating: (on: boolean) => void;
  onOpen: (id: string) => void;
  onCreate: (details: Details, place: Place) => Promise<unknown>;
  menu: (card: Card) => Item[];
};

export function Welcome({ top, projects, creating, onCreating, onOpen, onCreate, menu }: Props) {
  return (
    <div className="welcome">
      {top}
      {!projects.length ? (
        <ProjectDialog onSubmit={onCreate} />
      ) : (
        creating && (
          <div className="shade" onKeyDown={(e) => e.key === "Escape" && onCreating(false)}>
            <ProjectDialog onSubmit={onCreate} onCancel={() => onCreating(false)} />
          </div>
        )
      )}
      <div className="cards">
        {projects.map((p) => (
          <button key={p.id} className="card project" aria-disabled={!!p.failure} onContextMenu={menuFor(() => menu(p))} onClick={() => !p.failure && onOpen(p.id)}>
            <Preview card={p} />
            <span className="row">
              <Badge name={p.name} />
              <strong className="cut grow">{p.name}</strong>
              {p.repo && <span className="chip cut">{p.repo}{p.unsent && " · not sent"}</span>}
            </span>
            <span className={p.failure ? "bad" : "dim"}>{p.failure ?? (p.description || "No description yet.")}</span>
            {p.materials.length > 0 && <span className="row dim">{p.materials.map((m) => <span key={m} className="chip">{m}</span>)}</span>}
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
