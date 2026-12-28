/** The "tierra" module that scripts import. It only talks to the core through `host`. Types: tierra.d.ts. */
const host = globalThis.__host;
delete globalThis.__host;

const MADE = Symbol("made by tierra");
const make = (kind, rest) => Object.freeze({ ...rest, kind, [MADE]: true });
const is = (value, kind) => !!value && value[MADE] === true && value.kind === kind;

export const separator = make("separator", {});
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

function handle(id) {
  const now = () => {
    const found = state().parts.find((p) => p.id === id);
    if (!found) throw new Error("that part was removed");
    return found;
  };
  const add = (feature) => change({ do: "addFeature", part: id, feature });
  const self = {
    id,
    get name() { return now().name; },
    get material() { return now().material; },
    get color() { return now().color; },
    get size() { return now().size; },
    get volume() { return now().volume; },
    hole: ({ x = 0, y = 0, diameter }) => (add({ kind: "hole", x: typed(x), y: typed(y), diameter: typed(diameter) }), self),
    fillet: ({ edges = "vertical", radius }) => (add({ kind: "fillet", edges, radius: typed(radius) }), self),
    chamfer: ({ edges = "top", size }) => (add({ kind: "chamfer", edges, size: typed(size) }), self),
    shell: ({ open = "top", thickness }) => (add({ kind: "shell", open, thickness: typed(thickness) }), self),
    extrude: (def) => (add(extrude(def, false)), self),
    cut: (def) => (add(extrude(def, true)), self),
    move: (x, y = 0, z = 0) => (change({ do: "movePart", part: id, at: [x, y, z].map(typed) }), self),
    set({ name, material, color }) {
      if (name !== undefined) change({ do: "renamePart", part: id, name });
      if (material !== undefined) change({ do: "setMaterial", part: id, material });
      if (color !== undefined) change({ do: "setColor", part: id, color });
      return self;
    },
    remove: () => change({ do: "removePart", part: id }),
  };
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
  if (is(entry, "menu")) {
    return { kind: "menu", name: entry.name, where: entry.where, items: entry.items.map((e, i) => describe(e, selected, [...path, i])) };
  }
  if (!is(entry, "action")) throw new Error("menu items are action(), menu() or separator");
  const params = Object.entries(entry.params ?? {}).map(([name, p]) => {
    if (!p || p[MADE] !== true) throw new Error(`the parameter ${name} needs length(), count(), choice() or text()`);
    return { name, type: p.kind, start: String(p.start), options: p.options ?? [] };
  });
  const enabled = entry.enabled ? !!entry.enabled(context(selected)) : true;
  return { kind: "action", name: entry.name, where: entry.where ?? "bar", params, enabled, path };
}

/** What a file puts in the menus, or null when it is only a helper. */
export function __list(entry, selected) {
  if (!is(entry, "action") && !is(entry, "menu")) return "null";
  return JSON.stringify(describe(entry, selected, []));
}

export function __run(entry, path, values, selected) {
  for (const i of path) entry = entry?.items?.[i];
  if (!is(entry, "action")) throw new Error("that action is no longer in the script");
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
  const done = entry.run(context(selected), params);
  if (done && typeof done.then === "function") throw new Error("run() cannot be async");
  return entry.name;
}
