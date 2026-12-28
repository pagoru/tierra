/** The "tierra" module that scripts import. It only talks to the core through `host`. Types: tierra.d.ts. */
const host = globalThis.__host;
delete globalThis.__host;

const MADE = Symbol("made by tierra");
const make = (kind, rest) => Object.freeze({ ...rest, kind, [MADE]: true });
const is = (value, kind) => !!value && value[MADE] === true && value.kind === kind;

export const separator = make("separator", {});
export const motion = (def) => {
  if (!def || typeof def.name !== "string" || typeof def.frame !== "function") throw new Error("motion() needs a name and frame()");
  return make("motion", { seconds: 2, ...def });
};
export const feature = (def) => {
  if (!def || typeof def.name !== "string" || typeof def.build !== "function") throw new Error("feature() needs a name and build()");
  return make("feature", def);
};
export const action = (def) => {
  if (!def || typeof def.name !== "string" || typeof def.run !== "function") throw new Error("action() needs a name and run()");
  return make("action", def);
};
export const menu = (def) => {
  if (!def || typeof def.name !== "string" || !Array.isArray(def.items)) throw new Error("menu() needs a name and items");
  return make("menu", { where: "bar", ...def });
};
export const length = (start) => make("length", { start });
export const count = (start) => make("count", { start });
export const text = (start) => make("text", { start });
export const choice = (options) => make("choice", { options, start: options[0] });

export const view = (def) => {
  if (!def || typeof def.name !== "string" || typeof def.show !== "function") throw new Error("view() needs a name and show()");
  return make("view", { tabs: ["design", "assembly"], ...def });
};
export const panel = ({ title = "", corner = "bottom-right", items = [] }) => make("panel", { title, corner, items });
export const label = ({ at, text }) => make("label", { at, text });
export const dimension = ({ from, to, text }) => make("dimension", { from, to, text });
export const pin = ({ at, action }) => make("pin", { at, action });
export const slider = ({ label, min, max, value, onChange }) => make("slider", { label, min, max, value, onChange });
export const toggle = ({ label, value, onChange }) => make("toggle", { label, value, onChange });

/** A number or a formula, as the recipe keeps it. */
function typed(value) {
  if (typeof value === "string") return value;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${value} is not a size`);
  const short = String(value);
  return short.includes("e") ? value.toFixed(9) : short;
}

const state = () => JSON.parse(host.state());
const change = (command) => host.change(JSON.stringify(command));
const shape = (s) => {
  const out = { ...s };
  for (const key of ["x", "y", "w", "h", "d", "r"]) if (key in out) out[key] = typed(out[key]);
  return out;
};
const extrude = ({ shapes, from = 0, depth }, cut) => ({ kind: "extrude", shapes: shapes.map(shape), from: typed(from), depth: typed(depth), cut });

/** The steps a part can take. `add` keeps or runs each one, and gives back what to chain on. */
const steps = (add) => ({
  hole: ({ x = 0, y = 0, diameter }) => add({ kind: "hole", x: typed(x), y: typed(y), diameter: typed(diameter) }),
  fillet: ({ edges = "vertical", radius }) => add({ kind: "fillet", edges, radius: typed(radius) }),
  chamfer: ({ edges = "top", size }) => add({ kind: "chamfer", edges, size: typed(size) }),
  shell: ({ open = "top", thickness }) => add({ kind: "shell", open, thickness: typed(thickness) }),
  extrude: (def) => add(extrude(def, false)),
  cut: (def) => add(extrude(def, true)),
});

function copy(part, id) {
  const self = {
    id,
    get at() {
      const found = state().parts.find((p) => p.id === part)?.copies.find((c) => c.id === id);
      if (!found) throw new Error("that copy was removed");
      return found.at;
    },
    move: (x, y = 0, z = 0) => (change({ do: "moveCopy", copy: id, at: [x, y, z].map(typed) }), Object.freeze(self)),
    remove: () => change({ do: "removeCopy", copy: id }),
  };
  return Object.freeze(self);
}

function handle(id) {
  const now = () => {
    const found = state().parts.find((p) => p.id === id);
    if (!found) throw new Error("that part was removed");
    return found;
  };
  const self = {
    id,
    get name() { return now().name; },
    get material() { return now().material; },
    get color() { return now().color; },
    get size() { return now().size; },
    get volume() { return now().volume; },
    get at() { return now().at; },
    get copies() { return now().copies.map((c) => copy(id, c.id)); },
    copy(x = 0, y = 0, z = 0) {
      change({ do: "addCopy", part: id, at: [x, y, z].map(typed) });
      return copy(id, now().copies.at(-1).id);
    },
    get box() {
      const [min, max] = now().box;
      const middle = (i) => (min[i] + max[i]) / 2;
      return { min, max, center: [middle(0), middle(1), middle(2)], top: [middle(0), middle(1), max[2]] };
    },
    move: (x, y = 0, z = 0) => (change({ do: "movePart", part: id, at: [x, y, z].map(typed) }), self),
    set({ name, material, color }) {
      if (name !== undefined) change({ do: "renamePart", part: id, name });
      if (material !== undefined) change({ do: "setMaterial", part: id, material });
      if (color !== undefined) change({ do: "setColor", part: id, color });
      return self;
    },
    remove: () => change({ do: "removePart", part: id }),
  };
  // Added one by one so that the getters above stay getters.
  Object.assign(self, steps((feature) => (change({ do: "addFeature", part: id, feature }), self)));
  return Object.freeze(self);
}

function newPart(name, { material = "PLA", color = "#e8a21c", at }, feature) {
  change({ do: "addPart", name, material, color, feature });
  const part = handle(state().parts.at(-1).id);
  if (at) part.move(...at);
  return part;
}

const studio = Object.freeze({
  box(name, { size: [w, h, depth], x = 0, y = 0, z = 0, radius = 0, ...look }) {
    return newPart(name, look, extrude({ shapes: [{ kind: "rect", x, y, w, h, r: radius }], from: z, depth }, false));
  },
  cylinder(name, { diameter, height, x = 0, y = 0, z = 0, ...look }) {
    return newPart(name, look, extrude({ shapes: [{ kind: "circle", x, y, d: diameter }], from: z, depth: height }, false));
  },
  extrude: (name, { shapes, from, depth, ...look }) => newPart(name, look, extrude({ shapes, from, depth }, false)),
});

function context(selected) {
  const parts = state().parts.map((p) => handle(p.id));
  const part = parts.find((p) => p.id === selected);
  return {
    studio,
    parts,
    part,
    selection: { parts: () => (part ? [part] : []) },
    variables: {
      get: (name) => host.value(name),
      set: (name, value) => change({ do: "setVariable", name, value: typed(value) }),
    },
    value: (formula) => host.value(typed(formula)),
    ui: { message: (message) => host.message(String(message)) },
  };
}

function describe(entry, selected, path) {
  if (is(entry, "separator")) return { kind: "separator" };
  if (is(entry, "view")) return { kind: "view", name: entry.name };
  if (is(entry, "motion")) return { kind: "motion", name: entry.name };
  if (is(entry, "feature")) return { kind: "feature", name: entry.name, params: describeParams(entry) };
  if (is(entry, "menu")) {
    return { kind: "menu", name: entry.name, where: entry.where, items: entry.items.map((e, i) => describe(e, selected, [...path, i])) };
  }
  if (!is(entry, "action")) throw new Error("menu items are action(), menu() or separator");
  return describeAction(entry, selected, path);
}

function describeParams(entry) {
  return Object.entries(entry.params ?? {}).map(([name, p]) => {
    if (!p || p[MADE] !== true) throw new Error(`the parameter ${name} needs length(), count(), choice() or text()`);
    return { name, type: p.kind, start: String(p.start), options: p.options ?? [] };
  });
}

function describeAction(entry, selected, path) {
  const params = describeParams(entry);
  const enabled = entry.enabled ? !!entry.enabled(context(selected)) : true;
  return { kind: "action", name: entry.name, where: entry.where ?? "bar", params, enabled, path };
}

/** What a file puts in the menus, or null when it is only a helper. */
export function __list(entry, selected) {
  if (!["action", "menu", "view", "feature", "motion"].some((kind) => is(entry, kind))) return "null";
  return JSON.stringify(describe(entry, selected, []));
}

function paramsOf(entry, values) {
  const given = JSON.parse(values);
  const params = {};
  for (const [name, p] of Object.entries(entry.params ?? {})) {
    const typedIn = given[name] ?? String(p.start);
    if (p.kind === "count") {
      const n = host.value(typedIn);
      if (!Number.isInteger(n) || n < 0 || n > 1000) throw new Error(`${name} must be a whole number from 0 to 1000`);
      params[name] = n;
    } else {
      if (p.kind === "choice" && !p.options.includes(typedIn)) throw new Error(`${name} must be one of ${p.options.join(", ")}`);
      params[name] = typedIn;
    }
  }
  return params;
}

function perform(entry, ctx, values) {
  if (!is(entry, "action")) throw new Error("that action is no longer in the script");
  const done = entry.run(ctx, paramsOf(entry, values));
  if (done && typeof done.then === "function") throw new Error("run() cannot be async");
  return entry.name;
}

export function __run(entry, path, values, selected) {
  for (const i of path) entry = entry?.items?.[i];
  return perform(entry, context(selected), values);
}

/** What a feature script adds to a part. */
export function __build(entry, values) {
  if (!is(entry, "feature")) throw new Error("that script is no longer a feature()");
  const made = [];
  const part = {};
  Object.assign(part, steps((feature) => {
    if (made.length >= 500) throw new Error("a feature can make 500 steps at most");
    made.push(feature);
    return part;
  }));
  const ctx = { part, value: (formula) => host.value(typed(formula)), variables: { get: (name) => host.value(name) } };
  const done = entry.build(ctx, paramsOf(entry, values));
  if (done && typeof done.then === "function") throw new Error("build() cannot be async");
  return JSON.stringify({ name: entry.name, made });
}

/** Every frame of a movement, 30 in a second. */
export function __motion(entry) {
  if (!is(entry, "motion")) throw new Error("that script is no longer a motion()");
  const seconds = Number(entry.seconds);
  if (!(seconds > 0 && seconds <= 30)) throw new Error("a motion lasts from 0 to 30 seconds");
  const count = Math.max(2, Math.round(seconds * 30) + 1);
  const ctx = context("");
  const frames = [];
  for (let i = 0; i < count; i++) {
    const moved = entry.frame((i / (count - 1)) * seconds, ctx);
    if (!Array.isArray(moved)) throw new Error("frame() returns a list of [part or copy, [x, y, z]]");
    frames.push(Object.fromEntries(moved.map(([thing, at]) => {
      if (!thing?.id || !at || at.length !== 3 || !at.every(Number.isFinite)) throw new Error("frame() returns a list of [part or copy, [x, y, z]]");
      return [thing.id, at];
    })));
  }
  return JSON.stringify({ seconds, frames });
}

function point(at) {
  const p = Array.isArray(at) ? at : at?.box?.top;
  if (!p || p.length !== 3 || !p.every(Number.isFinite)) throw new Error("`at` is a point [x, y, z] or a part");
  return p;
}

/** What `show` gives for the state now. */
function shown(entry, selected, state) {
  const ctx = context(selected);
  const items = entry.show({ ...ctx, state }) ?? [];
  if (!Array.isArray(items)) throw new Error("show() returns a list");
  return { ctx, items: items.slice(0, 500) };
}

const stateOf = (entry, state) => JSON.parse(state || "null") ?? JSON.parse(JSON.stringify(entry.state ?? {}));

export function __show(entry, tab, selected, state) {
  if (!is(entry, "view") || !entry.tabs.includes(tab)) return "null";
  const now = stateOf(entry, state);
  const inPanel = (item, path) => {
    if (typeof item === "string") return { kind: "text", text: item };
    if (is(item, "action")) return describeAction(item, selected, path);
    if (is(item, "slider")) return { kind: "slider", label: item.label, min: item.min, max: item.max, value: item.value, path };
    if (is(item, "toggle")) return { kind: "toggle", label: item.label, value: !!item.value, path };
    throw new Error("panels hold actions, sliders, toggles and text");
  };
  const items = shown(entry, selected, now).items.map((item, i) => {
    if (is(item, "panel")) return { kind: "panel", title: item.title, corner: item.corner, items: item.items.map((e, j) => inPanel(e, [i, j])) };
    if (is(item, "label")) return { kind: "label", at: point(item.at), text: String(item.text) };
    if (is(item, "pin")) return { kind: "pin", at: point(item.at), action: describeAction(item.action, selected, [i]) };
    if (is(item, "dimension")) {
      const from = point(item.from);
      const to = point(item.to);
      const far = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      return { kind: "dimension", from, to, text: String(item.text ?? `${Math.round(far * 100) / 100} mm`) };
    }
    throw new Error("show() returns panel(), label(), dimension() and pin()");
  });
  return JSON.stringify({ name: entry.name, state: now, items });
}

/** A click or a change in a view. Returns the new state, and what to call the commit. */
export function __event(entry, selected, state, path, value, values) {
  if (!is(entry, "view")) throw new Error("that view is no longer in the script");
  const now = stateOf(entry, state);
  const { ctx, items } = shown(entry, selected, now);
  let item = items[path[0]];
  if (path.length > 1) item = item?.items?.[path[1]];
  if (is(item, "pin")) item = item.action;
  let name;
  if (is(item, "slider")) {
    item.onChange?.(Math.min(item.max, Math.max(item.min, Number(value))), ctx);
    name = `${entry.name}: ${item.label}`;
  } else if (is(item, "toggle")) {
    item.onChange?.(value === "true", ctx);
    name = `${entry.name}: ${item.label}`;
  } else {
    name = perform(item, ctx, values);
  }
  return JSON.stringify({ name, state: now });
}
