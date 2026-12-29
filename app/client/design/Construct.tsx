/** A curve or surface being set up, or changed. */
import type { Body, Source } from "../api";
import { icons } from "../icons";
import { Choice, Length } from "../ui";
import { TOOLS } from "./constructTools";

type Props = {
  body: Body;
  field: number;
  setField: (field: number) => void;
  set: (body: Body) => void;
  name: (source: Source) => string;
  error: string;
  ready: boolean;
  onAccept: () => void;
  onCancel: () => void;
};

export function Construct({ body, field, setField, set, name, error, ready, onAccept, onCancel }: Props) {
  const tool = TOOLS[body.tool];
  const change = (key: string, value: string) => set({ ...body, values: { ...body.values, [key]: value } });
  return (
    <>
      <h2>{body.name || tool.name}</h2>
      {tool.picks?.map((spec, i) => (
        <fieldset key={spec.pick} className={i === field ? "picks on" : "picks"} onClick={() => setField(i)}>
          <legend>{spec.pick}{spec.optional ? " (optional)" : ""}</legend>
          {body.picks[i]?.map((source, k) => (
            <div className="item on picked" key={k}>
              <span className="grow cut">{name(source)}</span>
              <button title="Remove" aria-label={`Remove ${name(source)}`} onClick={() => set({ ...body, picks: body.picks.map((l, f) => (f === i ? l.filter((_, x) => x !== k) : l)) })}>{icons.close}</button>
            </div>
          ))}
          {!body.picks[i]?.length && <p className="dim">{i === field ? "Click it in the view or in the list." : "Click here to pick."}</p>}
        </fieldset>
      ))}
      {tool.values?.map((v) => {
        if (v.when && body.values[v.when[0]] !== v.when[1]) return null;
        const value = body.values[v.key] ?? v.start;
        if (v.type === "choice") return <Choice key={v.key} label={v.label} value={value} options={v.options.map((o) => [o, o] as const)} onChange={(next) => change(v.key, next)} />;
        if (v.type === "check") return <label key={v.key} className="check"><input type="checkbox" checked={value === "true"} onChange={(e) => change(v.key, String(e.target.checked))} />{v.label}</label>;
        if (v.type === "points") return <label key={v.key} className="points"><span>{v.label}</span><textarea rows={5} spellCheck={false} defaultValue={value} onBlur={(e) => change(v.key, e.target.value)} /></label>;
        if (v.type === "number") return <label key={v.key} className="field"><span>{v.label}</span><input key={value} defaultValue={value} onBlur={(e) => e.target.value !== value && change(v.key, e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /></label>;
        return <Length key={v.key} label={v.label} value={value} onCommit={(next) => change(v.key, next)} />;
      })}
      {tool.note && <p className="dim">{tool.note}</p>}
      {error && <p className="bad">{error}</p>}
      <div className="row">
        <button className="primary" disabled={!ready} onClick={onAccept}>Accept</button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}
