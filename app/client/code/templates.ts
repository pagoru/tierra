/** A new script of each kind, and the calls that the API panel writes. Fields in ${} are filled in with Tab. */
export const TEMPLATES: Record<string, string> = {
  Action: `import { action, length } from "tierra";

export default action({
  name: "My action",
  where: "part",
  params: { radius: length(2) },
  run({ part }, p) {
    part?.fillet({ edges: "vertical", radius: p.radius });
  },
});
`,
  Menu: `import { action, menu } from "tierra";

const count = action({
  name: "Count parts",
  run({ parts, ui }) {
    ui.message(\`\${parts.length} parts\`);
  },
});

export default menu({ name: "My menu", items: [count] });
`,
  Feature: `import { feature, length } from "tierra";

export default feature({
  name: "My feature",
  params: { size: length(3) },
  build({ part }, p) {
    part.hole({ diameter: p.size });
  },
});
`,
  Motion: `import { motion } from "tierra";

export default motion({
  name: "My motion",
  seconds: 2,
  frame(t, { parts }) {
    return parts.map((part) => [part, [0, 0, t * 10]]);
  },
});
`,
  View: `import { panel, view } from "tierra";

export default view({
  name: "My view",
  show({ parts }) {
    return [panel({ title: "Parts", items: parts.map((p) => p.name) })];
  },
});
`,
};

export const API: [name: string, snippet: string, does: string][] = [
  ["studio.box", 'studio.box("${name}", { size: [${20}, ${20}, ${10}] });', "Makes a box part"],
  ["studio.cylinder", 'studio.cylinder("${name}", { diameter: ${10}, height: ${8} });', "Makes a cylinder part"],
  ["studio.extrude", 'studio.extrude("${name}", { shapes: [{ kind: "circle", x: ${0}, y: ${0}, d: ${8} }], depth: ${4} });', "Makes a part from shapes"],
  ["part.hole", "part.hole({ x: ${0}, y: ${0}, diameter: ${5} });", "Adds a hole"],
  ["part.fillet", 'part.fillet({ edges: "${vertical}", radius: ${2} });', "Rounds edges"],
  ["part.chamfer", 'part.chamfer({ edges: "${top}", size: ${1} });', "Bevels edges"],
  ["part.shell", 'part.shell({ open: "${top}", thickness: ${1.2} });', "Hollows the part"],
  ["part.extrude", 'part.extrude({ shapes: [{ kind: "circle", x: ${0}, y: ${0}, d: ${8} }], depth: ${4} });', "Adds material"],
  ["part.cut", 'part.cut({ shapes: [{ kind: "rect", x: ${0}, y: ${0}, w: ${8}, h: ${8} }], depth: ${4} });', "Removes material"],
  ["part.move", "part.move(${0}, ${0}, ${0});", "Moves the part"],
  ["variables.get", 'const ${value} = variables.get("${name}");', "Reads a variable"],
  ["variables.set", 'variables.set("${name}", ${10});', "Sets a variable"],
  ["ui.message", 'ui.message("${text}");', "Shows a note"],
];
