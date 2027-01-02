/** Uses the real app like a person would, through WebKit's WebDriver. See docs/development.md. */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";

const binary = resolve(process.argv[2] ?? "app/target/debug/tierra");
const shots = process.argv[3] && resolve(process.argv[3]);
if (shots) mkdirSync(shots, { recursive: true });
const home = mkdtempSync(join(tmpdir(), "tierra-e2e-"));
const settings = mkdtempSync(join(tmpdir(), "tierra-e2e-settings-"));
const port = 4460;
/** A local repository with an issues branch stands in for Tierra's. */
const issues = mkdtempSync(join(tmpdir(), "tierra-e2e-issues-"));
const remote = join(issues, "remote.git");
const seed = join(issues, "seed");
mkdirSync(seed);
for (const args of [["init", "-q", "-b", "issues"], ["-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "-q", "--allow-empty", "-m", "Start"]]) {
  execFileSync("git", ["-C", seed, ...args]);
}
execFileSync("git", ["clone", "-q", "--bare", seed, remote]);
/** In place of `gh`: one repo, and new ones are folders. */
const gh = join(issues, "gh");
writeFileSync(gh, `#!/bin/sh
case "$1 $2" in
  "repo create") git init -q --bare -b main "${issues}/$3.git" && echo "${issues}/$3.git" ;;
  "api graphql") echo '{"data":{"viewer":{"login":"maker","repositories":{"nodes":[{"nameWithOwner":"maker/parts","url":"${issues}/parts.git","visibility":"PRIVATE","isEmpty":true,"file":null}]}}}}' ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
/** In place of a printer: Moonraker, halfway through a print. */
const printer = { state: "printing", asked: [] };
const gcode = ["G90", "M82", "G92 E0"];
let pushed = 0;
for (let layer = 1; layer <= 40; layer++) {
  gcode.push(`G1 Z${(layer * 0.2).toFixed(1)}`, "G1 X60 Y60");
  for (const [x, y] of [[120, 60], [120, 120], [60, 120], [60, 60]]) gcode.push(`G1 X${x} Y${y} E${++pushed}`);
}
const file = gcode.join("\n") + "\n";
/** One gray dot. */
const dot = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkaPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const moonraker = createServer((request, reply) => {
  const { pathname } = new URL(request.url, "http://printer");
  if (request.method === "POST") {
    printer.asked.push(pathname);
    if (pathname.endsWith("/pause")) printer.state = "paused";
  }
  const json = (result) => reply.end(JSON.stringify({ result }));
  if (pathname === "/printer/objects/query")
    json({ status: {
      webhooks: { state: "ready" },
      print_stats: { state: printer.state, filename: "spacer.gcode", print_duration: 600 },
      virtual_sdcard: { progress: 0.5, file_position: Math.floor(file.length / 2) },
      extruder: { temperature: 215, target: 215 },
      heater_bed: { temperature: 60, target: 60 },
      motion_report: { live_position: [90, 60, 4, 0] },
    } });
  else if (pathname === "/server/files/metadata") json({ estimated_time: 1800 });
  else if (pathname === "/server/files/gcodes/spacer.gcode") reply.end(file);
  else if (pathname === "/server/webcams/list") json({ webcams: [{ enabled: true, snapshot_url: `http://127.0.0.1:${moonraker.address().port}/snapshot` }] });
  else if (pathname === "/snapshot") reply.end(dot);
  else json("ok");
});
await new Promise((done) => moonraker.listen(0, "127.0.0.1", done));
const driver = spawn("WebKitWebDriver", [`--port=${port}`], {
  env: { ...process.env, TIERRA_HOME: home, TIERRA_SETTINGS: settings, XDG_DATA_HOME: join(settings, "data"), TIERRA_ISSUES: join(issues, "data"), TIERRA_ISSUES_REMOTE: remote, TIERRA_GH: gh, TAURI_AUTOMATION: "true", TAURI_WEBVIEW_AUTOMATION: "true" },
  stdio: "inherit",
});
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function call(method, path, body) {
  const reply = await fetch(`http://127.0.0.1:${port}${path}`, { method, body: body && JSON.stringify(body) });
  const { value } = await reply.json();
  if (value?.error) throw new Error(`${path}: ${value.error}: ${value.message}`);
  return value;
}

let session;
const on = (method, path, body) => call(method, `/session/${session}${path}`, body);
const js = (script, ...args) => on("POST", "/execute/sync", { script, args });
const KEY = "element-6066-11e4-a52e-4f735466cecf";

async function until(what, check, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) {
      if (shots) await shot("failed");
      throw new Error(`waited too long for: ${what}\n${await js("return document.body.innerText")}`);
    }
    await pause(60);
  }
}
const text = (t) => until(`“${t}”`, () => js("return document.body.innerText.includes(arguments[0])", t));
const gone = (t) => until(`no “${t}”`, () => js("return !document.body.innerText.includes(arguments[0])", t));
/** The first enabled element that fits, by CSS selector and text. */
const find = (css, t = "") =>
  until(`${css} ${t}`, () => js("return [...document.querySelectorAll(arguments[0])].find((e) => !e.disabled && e.innerText.includes(arguments[1])) ?? null", css, t));
const click = async (css, t) => on("POST", `/element/${(await find(css, t))[KEY]}/click`, {});
const type = async (element, value) => {
  await on("POST", `/element/${element[KEY]}/click`, {});
  await js("arguments[0].select()", element);
  await on("POST", `/element/${element[KEY]}/value`, { text: value });
};
const field = async (label, value, nth = 0) => {
  const input = await until(`field ${label}`, () =>
    js("return [...document.querySelectorAll('.field')].filter((f) => f.firstChild.innerText === arguments[0])[arguments[1]]?.querySelector('input') ?? null", label, nth));
  await type(input, value + "\uE007");
};
const hover = ([x, y]) =>
  on("POST", "/actions", { actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", duration: 40, x, y }] }] });
const keys = (value) =>
  on("POST", "/actions", { actions: [{ type: "key", id: "keys", actions: [...value].flatMap((v) => [{ type: "keyDown", value: v }, { type: "keyUp", value: v }]) }] });
const drag = (a, b) =>
  on("POST", "/actions", {
    actions: [{
      type: "pointer", id: "mouse", parameters: { pointerType: "mouse" },
      actions: [
        { type: "pointerMove", duration: 0, x: a[0], y: a[1] },
        { type: "pointerDown", button: 0 },
        { type: "pointerMove", duration: 80, x: b[0], y: b[1] },
        { type: "pointerUp", button: 0 },
      ],
    }],
  });
async function shot(name) {
  if (!shots) return;
  await pause(400);
  writeFileSync(join(shots, `${name}.png`), Buffer.from(await on("GET", "/screenshot"), "base64"));
}
const bars = () => js("return [...document.querySelectorAll('.steps')].map((e) => e.getAttribute('aria-label'))");
const project = () => JSON.parse(readFileSync(join(home, "z-axis", "tierra.json"), "utf8"));
const git = (...args) => execFileSync("git", ["-C", join(home, "z-axis"), ...args], { encoding: "utf8" }).trim();
function same(got, want, what) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  console.log(`ok: ${what}`);
}

try {
  await pause(500);
  ({ sessionId: session } = await call("POST", "/session", {
    capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary, args: [] } } },
  }));
  await on("POST", "/window/rect", { width: 1400, height: 900 }).catch(() => {});
  await text("New project");
  await type(await find(".new input"), "Z axis");
  await click(".new button.primary");
  await text("Your sketches and parts show up here");
  same(git("log", "--format=%s"), "Create the project", "a new project is a git repo");

  await click('[aria-label="Design tools"] button', "Sketch");
  await click(".side.right button", "Top plane");
  await click('[aria-label="Corner rectangle"]');
  same(await js("return !!document.querySelector('.view3d .canvas') && !!document.querySelector('.view3d .board')"), true, "a sketch is drawn inside the 3D view");
  // The camera takes a moment to turn to the plane.
  await pause(600);
  const middle = await js("const b = document.querySelector('.board').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2].map(Math.round)");
  // Both corners by typing: X and Y, then width and height.
  await hover(middle);
  await keys("-45\uE004-20\uE007");
  await hover([middle[0] + 200, middle[1] - 80]);
  await keys("90\uE00440\uE007");
  await text("4 curves, 4 constraints, 1 closed regions");
  same(await js("return [...document.querySelectorAll('.sketching .side .field input')].map((i) => i.value)"), ["90", "40"], "typed sizes become dimensions");
  await shot("sketch");
  // A line across the left side, then Trim: first the piece outside, then what is left of it.
  const at = (x) => [middle[0] + x * 4, middle[1]];
  await click('[aria-label="Line"]');
  await hover(at(0));
  await keys("-60\uE0040\uE007");
  await hover(at(-30));
  await keys("30\uE0040\uE007");
  await text("5 curves, 5 constraints, 1 closed regions");
  await click('[aria-label="Trim"]');
  await hover(at(-55));
  await until("the piece to go", () => js("return !!document.querySelector('.board .trimmed')"));
  await shot("trim");
  await drag(at(-55), at(-55));
  await hover(at(-35));
  await text("5 curves, 5 constraints, 1 closed regions");
  await drag(at(-35), at(-35));
  await text("4 curves, 4 constraints, 1 closed regions");
  console.log("ok: Trim cuts a line at the crossing, then takes the rest");
  await click("button", "Finish sketch");
  await text("Add Sketch 1");
  await click(".side.right button", "Extrude");
  await field("Depth", "14");
  await click("button.primary", "Accept");
  await text("Mass, solid");
  // Two points on the plate, and one Hole at both.
  await click('[aria-label="Design tools"] button', "Sketch");
  await click(".side.right button", "Top plane");
  await click('[aria-label="Point"]');
  for (const x of [-25, 25]) await drag(at(x), at(x));
  await click("button", "Finish sketch");
  await text("Add Sketch 2");
  await click(".side .item button", "Part 1");
  await click('[aria-label="Design tools"] [aria-label="Hole"]');
  await click(".side .item button", "Sketch 2");
  await field("Diameter", "15.2");
  await field("Print allowance", "0");
  await click("button.primary", "Accept");
  await gone("Cancel");
  // 14 * (90 * 40 - 2 * pi * 7.6^2)
  await text((14 * (3600 - 2 * Math.PI * 57.76)).toLocaleString("en-US", { maximumFractionDigits: 3 }));
  same(project().parts[0].features.length, 2, "a drawn plate with two holes has the volume worked out by hand");
  await click('[aria-label="Design tools"] [aria-label="Fillet"]');
  await click(".side.right select");
  await js("const s = document.querySelector('.side.right select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'vertical'); s.dispatchEvent(new Event('change', { bubbles: true }))");
  await field("Radius", "50");
  await text("the fillet does not fit on these edges");
  same(project().parts[0].features.length, 2, "a fillet that does not fit is refused");
  await click(".side.right button", "Cancel");
  await field("Name", "Z carriage");
  await text("Rename Part 1 to Z carriage");
  await shot("design");
  same(await js("return getComputedStyle(document.querySelector('.view .sizes.soft')).filter"), "blur(4px)", "the tilt-shift is on the dimensions too");
  // A round face picked in the view: the inside of a hole, which Delete face can close.
  await click('[aria-label="Design tools"] [aria-label="More Move face tools"]');
  await click(".toolbar .menu button", "Delete face");
  const hole = await js("const b = document.querySelector('.view .canvas').getBoundingClientRect(); return [b.x + b.width * 0.647, b.y + b.height * 0.355].map(Math.round)");
  await drag(hole, hole);
  await text("Face 1");
  await until("the preview", () => js("return [...document.querySelectorAll('.side.right button.primary')].some((b) => !b.disabled)"));
  await shot("delete-face");
  await click(".side.right button", "Cancel");
  console.log("ok: a round face is picked and Delete face closes the hole");

  // Coming back from a sketch puts the camera where it was, also with every part hidden.
  await click('[aria-label="Hide Z carriage"]');
  await click(".side .item button", "Sketch 1");
  const canvas = await find(".view .canvas");
  // The buttons over the canvas are hidden: the one just clicked stays lit.
  const snap = async () => {
    await js("document.querySelectorAll('.view .over, .view .sizes, .side, .steps, .toolbar, .titlebar').forEach((e) => (e.style.visibility = 'hidden'))");
    await pause(400);
    const png = await on("GET", `/element/${canvas[KEY]}/screenshot`);
    await js("document.querySelectorAll('.view .over, .view .sizes, .side, .steps, .toolbar, .titlebar').forEach((e) => (e.style.visibility = ''))");
    return png;
  };
  // A new view takes a moment to draw on a slow machine: wait until two pictures in a row agree.
  const picture = async () => {
    let last = await snap();
    await until("a still view", async () => last === (last = await snap()));
    return last;
  };
  const pill = async (title, option) => {
    await click(`.viewbar [title="${title}"]`);
    await click(".viewbar .menu button", option);
  };
  const left = await picture();
  await click(".side.right button", "Edit sketch");
  await click("button", "Cancel");
  const came = await picture();
  same(came === left, true, `the view is as it was before the sketch (${left.length} and ${came.length} bytes)`);
  await click('[aria-label="Show Z carriage"]');
  await pill("Views", "Isometric");

  // The sizes of the model are over it, until the button hides them.
  const sizes = () => js("return document.querySelectorAll('.view .sizes text').length");
  same((await sizes()) > 0, true, "the model has its dimensions");
  await click('.viewbar [title="Show or hide dimensions"]');
  same(await sizes(), 0, "the button hides the dimensions");
  await click('.viewbar [title="Show or hide dimensions"]');
  same((await sizes()) > 0, true, "and shows them again");

  // The view bar, and both buttons turn the view.
  await pill("Projection", "Perspective");
  await pill("Style", "Translucent");
  await pill("Views", "Top");
  await pause(400);
  const above = await picture();
  const [x, y] = await js("const r = arguments[0].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2].map(Math.round)", canvas);
  await drag([x, y], [x + 120, y + 60]);
  same((await picture()) !== above, true, "a drag turns the view");
  await shot("view");
  await pill("Projection", "Orthographic");
  await pill("Style", "Shaded with edges");
  await pill("Views", "Isometric");

  const before = project();

  const press = (name) => click(`.steps [aria-label="${name}"]`);
  await press("Roll back");
  await text("Roll back: Rename Part 1");
  same(project().parts[0].name, "Part 1", "rollback takes back the last change");
  await press("Go forward");
  await text("Go forward: Rename Part 1");
  same(project(), before, "forward brings it back");

  await click("[role=tab]", "Assembly");
  await text("0 of 0");
  await click(".item button", "Z carriage");
  await field("X", "12");
  await text("Assembly changes 1 of 1");
  await click("[role=tab]", "Design");
  await click(".strip button", "Start");
  await text("design changes [");
  same(project().parts, [], "a click on a step goes there");
  await click(".strip button", "Rename Part 1");
  await text("Go forward 5 design changes");
  same(project().parts[0].at, ["12", "0", "0"], "the assembly keeps its own changes");
  await click("[role=tab]", "Assembly");
  await press("Roll back");
  await text("Roll back: Move Z carriage");
  same(project(), before, "the assembly rolls back on its own");
  await shot("assembly");
  await click("[role=tab]", "Design");

  await click(".steps .dropdown > button", "Versions");
  await type(await find('[aria-label="Version name"]'), "v1.0");
  await click(".steps .menu button", "Create version");
  await until("a tag", () => git("tag") === "v1.0");
  await shot("versions");
  await click(".steps .menu button", "Start a branch");
  await find(".titlebar .dropdown button", "from-v1.0");
  same(git("rev-parse", "from-v1.0"), git("rev-parse", "v1.0"), "a branch starts from a version");

  await click(".titlebar .dropdown button", "from-v1.0");
  await click(".menu button", "Version tree");
  await click(".version", "Add Sketch 1");
  await click('.acts button', "Compare");
  await text("(only in what is open)");
  await shot("history");
  await click(".tree header button", "Full");
  await shot("history-full");
  await click(".version:not(.on)", "Rename Part 1 to Z carriage");
  await click('.acts button', "Open");
  await find(".titlebar .dropdown button", "older change");
  same(project(), before, "an older change opens");
  await click("[role=tab]", "Design");
  await click(".item button", "Z carriage");
  await field("Name", "Wide carriage");
  await until("a branch", () => git("branch", "--show-current").startsWith("from-"));
  // The notice above goes once the window has the branch, and everything under it moves up: wait, or a click misses.
  await until("no notice", () => js("return !document.querySelector('.notice')"));
  console.log("ok: editing an older change starts a branch");

  await click("[role=tab]", "Print");
  same(await bars(), ["Print history"], "Print has a history of its own");
  await js("window.seen = []; for (const t of ['pointerdown', 'pointerup', 'click']) addEventListener(t, (e) => window.seen.push(`${t} ${e.target.tagName} ${e.target.textContent.slice(0, 30)} ${e.clientX},${e.clientY}`), true)");
  await click("button", "STL");
  await text("Saved to").catch(async (e) => {
    console.log("STL export: events", await js("return window.seen"));
    console.log("STL export: button", await js("const b = [...document.querySelectorAll('button')].find((b) => b.innerText === 'STL'); if (!b) return null; const r = b.getBoundingClientRect(); const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [r.x, r.y, r.width, r.height, b.disabled, at?.outerHTML.slice(0, 200)]"));
    console.log("STL export: toast", await js("return document.querySelector('.toast')?.innerText ?? null"));
    try { console.log("STL export: exports", readdirSync(join(home, "z-axis", "exports"))); } catch { console.log("STL export: no exports folder"); }
    throw e;
  });
  await find(".strip button", "Current: ");
  await shot("print");
  same(readdirSync(join(home, "z-axis", "exports")).length, 1, "a part is saved as STL");

  await click("[role=tab]", "Design");
  await click("button[title=Scripts]");
  await click(".menu button", "Add example scripts");
  await click(".menu button", "Add spacers");
  await type(await find(".dialog input"), "2");
  await shot("script-form");
  await click(".dialog button.primary");
  await text("Spacer 2");
  same([project().parts.length, git("log", "-1", "--format=%s")], [3, "Add spacers"], "a script from the menu adds parts in one commit");
  await js("[...document.querySelectorAll('.item')].find((e) => e.innerText.includes('Spacer 1')).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 160 }))");
  await find(".menu.context button", "Round vertical edges");
  await shot("part-menu");
  await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");

  await click("[role=tab]", "Scripting");
  await click(".side .item button", "my-tools.ts");
  await text("Add spacers");
  await shot("code");
  await type(await find(".side input"), "hello");
  await click(".side form button", "New");
  await click(".side .item.on button", "hello.ts");
  await until("the new script", () => js("return document.querySelector('.cm-content')?.innerText.includes('My action')"));
  same(git("log", "-1", "--format=%s"), "Save script hello.ts", "a new script is a commit");
  await js("document.querySelector('.cm-content').focus()");
  await js("document.execCommand('selectAll')");
  await on("POST", "/actions", { actions: [{ type: "key", id: "keys", actions: [..."const n: number = \"x\";"].flatMap((value) => [{ type: "keyDown", value }, { type: "keyUp", value }]) }] });
  await until("a type error", () => js("return !!document.querySelector('.cm-lintRange-error')"), 30000);
  console.log("ok: the editor shows a type error");
  await shot("code-error");
  await click(".scripting button", "Discard");
  await until("the outline", () => js("return document.querySelector('.outline')?.innerText.includes('name')"));
  await js("document.querySelector('.cm-content').focus()");
  await js("document.execCommand('selectAll')");
  await on("POST", "/actions", { actions: [{ type: "key", id: "keys", actions: [...'declare const s: import("tierra").Studio;\uE007s.'].flatMap((value) => [{ type: "keyDown", value }, { type: "keyUp", value }]) }] });
  await until("Brisa's completion dialog", () => js("return document.querySelector('.cp-list')?.innerText.includes('cylinder')"), 30000);
  console.log("ok: the editor lists the script API");
  await shot("code-completion");
  await click(".scripting button", "Discard");
  await type(await find(".side input"), "everywhere");
  await click(".side label", "For all projects");
  await click(".side form button", "New");
  await click(".side .item.on button", "everywhere.ts");
  await until("the shared tool", () => js("return document.querySelector('.cm-content')?.innerText.includes('My action')"));
  same(execFileSync("git", ["-C", settings, "log", "-1", "--format=%s"], { encoding: "utf8" }).trim(), "Save tool everywhere.ts", "a tool for all projects is a commit in the settings repo");

  await click("[role=tab]", "Design");
  await click(".item button", "Spacer 1");
  await text("10 mm");
  await click(".tools button", "Bolt circle");
  await click(".dialog button", "Run");
  await until("the script step", () => js("return [...document.querySelectorAll('.item')].some((e) => e.innerText.includes('bolt-circle.ts'))"));
  same(git("log", "-1", "--format=%s"), "Add a script to Spacer 1", "a feature script is a step of a part");
  await click("[role=tab]", "Assembly");
  await click(".item button", "Spacer 2");
  await click(".side.right button", "Add a copy");
  await until("the copy", () => js("return [...document.querySelectorAll('.item')].some((e) => e.innerText.includes('copy 1'))"));
  same(git("log", "-1", "--format=%s"), "Copy Spacer 2", "a copy of a part is a step of the assembly");
  await click(".side button", "Play Lift apart");
  await click(".side button", "Stop Lift apart");
  console.log("ok: a motion plays and stops");
  await shot("assembly");
  await click(".panel label", "Names");
  await until("a name on the part", () => js("return [...document.querySelectorAll('.anchored')].some((e) => e.innerText === 'Spacer 2')"));
  await click(".panel button", "Count the parts");
  await text("3 parts");
  console.log("ok: a script view draws sizes and names, and its buttons work");
  await shot("script-view");
  // A face picked on the model, cut into its part.
  await click("[role=tab]", "Design");
  for (const name of ["Spacer 1", "Spacer 2"]) await click(`[aria-label="Hide ${name}"]`);
  await click('.viewbar [title="Views"]');
  await click(".viewbar .menu button", "Top");
  await pause(400);
  const view = await js("const b = document.querySelector('.view .canvas').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2].map(Math.round)");
  await drag(view, view);
  await click('[aria-label="Design tools"] [aria-label="Extrude"]');
  await text("Face of Wide carriage");
  await click(".side .seg button", "Remove");
  await field("Depth", "2");
  await shot("extrude-face");
  await click("button.primary", "Accept");
  await text("Cut Wide carriage");
  await until("the cut", () => git("log", "-1", "--format=%s") === "Cut Wide carriage");
  same([project().parts[0].features.at(-1).op, git("log", "-1", "--format=%s")], ["remove", "Cut Wide carriage"], "a face is cut into its part");
  // One edge picked in the view: the pointer says when it is over one.
  let edge;
  for (let dy = 40; !edge && dy < 360; dy += 4) {
    await hover([view[0], view[1] + dy]);
    if (await js("return document.querySelector('.tip')?.innerText.startsWith('Edge of') ?? false")) edge = [view[0], view[1] + dy];
  }
  same(!!edge, true, "an edge can be pointed at");
  await drag(edge, edge);
  await click('[aria-label="Design tools"] [aria-label="Fillet"]');
  await text("Edge 1");
  await field("Radius", "1");
  await until("the preview", () => js("return [...document.querySelectorAll('.side.right button.primary')].some((b) => !b.disabled)"));
  await shot("fillet-edge");
  await click("button.primary", "Accept");
  await text("1 edge");
  await until("the fillet", () => git("log", "-1", "--format=%s") === "Add a fillet to Wide carriage");
  same(project().parts[0].features.at(-1).points?.length, 1, "a picked edge is filleted");
  // A mirrored copy as a part of its own, then deleted again.
  const parts = project().parts.length;
  await click('[aria-label="More Linear pattern tools"]');
  await click('[aria-label="Design tools"] .menu button', "Mirror");
  await click(".side.right .seg button", "New parts");
  await until("the preview", () => js("return [...document.querySelectorAll('.side.right button.primary')].some((b) => !b.disabled)"));
  await shot("mirror");
  await click("button.primary", "Accept");
  await until("the mirror", () => git("log", "-1", "--format=%s") === "Mirror Wide carriage");
  same([project().parts.length, project().parts.at(-1).features[0].kind], [parts + 1, "copy"], "a mirrored part is added and follows its source");
  // Boolean lists only what is picked, and finds the rest by name.
  await click(".side .item button", "Wide carriage 2");
  await click('[aria-label="Design tools"] [aria-label="Boolean"]');
  await find(".picks .item", "Wide carriage 2");
  const listed = () => js("return [...document.querySelectorAll('.side.right .picks .item')].map((e) => e.innerText.trim())");
  same(await listed(), ["Wide carriage 2"], "only the picked part is listed");
  await type(await find('[aria-label="Search tools"]'), "wide carr\uE007");
  await until("the found part", async () => (await listed()).length === 2);
  await shot("boolean");
  await click('[aria-label="Remove Wide carriage 2"]');
  same(await listed(), ["Wide carriage"], "a picked part can be removed");
  await click(".side.right button", "Cancel");
  console.log("ok: Boolean picks parts by search");
  await click(".side .item button", "Wide carriage 2");
  await click('[aria-label="More Boolean tools"]');
  await click('[aria-label="Design tools"] .menu button', "Delete part");
  await click("button.primary", "Accept");
  await until("the delete", () => git("log", "-1", "--format=%s") === "Delete Wide carriage 2");
  same(project().parts.length, parts, "the part is gone");
  await find('[aria-label="Design tools"] .tool > button[aria-label="Delete part"]');
  console.log("ok: Delete part removes it, and stays on the tool bar");
  // The commit is made before the window hears of it: wait for both.
  const done = async (message) => {
    await until(message, () => git("log", "-1", "--format=%s") === message);
    await text(message);
  };
  await text("Delete Wide carriage 2");
  const tool = async (group, name) => {
    await click(`[aria-label="More ${group} tools"]`);
    await click('[aria-label="Design tools"] .menu button', name);
  };
  const accept = async (message) => {
    await until("the preview", () => js("return [...document.querySelectorAll('.side.right button.primary')].some((b) => !b.disabled)"));
    await click("button.primary", "Accept");
    await done(message);
  };
  // M puts arrows on the picked part: drag one, type a turn, and it is one step.
  await click(".side .item button", "Wide carriage");
  await keys("m");
  const tip = await until("the arrows", () => js("const c = document.querySelector('.triad [aria-label=\\'Move along Z\\']'); if (!c) return null; const b = c.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2].map(Math.round)"));
  await drag(tip, [tip[0] + 30, tip[1] - 40]);
  await until("the drag", () => js("return !!document.querySelector('.moving input') && [...document.querySelectorAll('.moving input')].some((i) => i.value !== '0')"));
  await field("Turn Z (°)", "90");
  await until("the preview", () => js("return [...document.querySelectorAll('.side.right button.primary')].some((b) => !b.disabled)"));
  await shot("move");
  await accept("Transform Wide carriage");
  const moved = project().parts[0].features.at(-1).by;
  same([moved.kind, moved.rz, [moved.x, moved.y, moved.z].some((v) => v !== "0")], ["free", "90", true], "a part is dragged and turned with the arrows");
  await click('.side.right [aria-label^="Delete Transform"]');
  await done("Delete the transform of Wide carriage");
  await tool("Plane", "Plane");
  await shot("plane");
  await accept("Add Plane 1");
  same(project().references[0].frame.origin, [0, 0, 20], "a plane stands off another one");
  await click('[aria-label="Delete Plane 1"]');
  await done("Delete Plane 1");
  await tool("Variable", "Composite part");
  await type(await find('[aria-label="Search parts"]'), "Spacer 1\uE007");
  await find(".picks .item", "Spacer 1");
  await shot("composite");
  await accept("Add Composite 1");
  await click('[aria-label="Delete Composite 1"]');
  await done("Delete Composite 1");
  await tool("Variable", "Derived");
  await js("window.pick = (i, text) => { const s = document.querySelectorAll('.side.right select')[i]; const value = [...s.options].find((o) => o.text === text).value; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, value); s.dispatchEvent(new Event('change', { bubbles: true })); }");
  await until("the projects", () => js("return [...document.querySelectorAll('.side.right option')].some((o) => o.text === 'Z axis')"));
  await js("window.pick(0, 'Z axis')");
  await until("its parts", () => js("return document.querySelectorAll('.side.right select').length === 3"));
  await js("window.pick(2, 'Spacer 1')");
  await shot("derived");
  await accept("Add Spacer 1");
  same(project().parts.at(-1).features[0].kind, "derived", "a part is derived from a project");
  // A face thickened into a part of its own, then changed in the same dialog.
  const had = project().parts.length;
  await click('[aria-label="Design tools"] [aria-label="Thicken"]');
  await drag(view, view);
  await text("Face of Wide carriage");
  const ready = () => js("return [...document.querySelectorAll('.side.right button.primary')].some((b) => !b.disabled)");
  await until("the preview", ready);
  await shot("thicken");
  await click("button.primary", "Accept");
  await until("the new part", () => project().parts.length === had + 1);
  await click(".side.right .item button", "Thicken");
  await field("Thickness 1", "3");
  await until("the preview", ready);
  await click("button.primary", "Accept");
  await until("the change", () => project().parts.at(-1).features[0].t1 === "3");
  await text("Change the thicken of");
  console.log("ok: a face is thickened and the feature is changed");
  // A sketch turned about an axis, with what it would look like before it is accepted.
  await click('[aria-label="Design tools"] [aria-label="Revolve"]');
  await shot("revolve");
  await text("Click a region of a sketch or a flat face.");
  await click('[aria-label="Design tools"] [aria-label="Rib"]');
  await text("Pick the sketch with the rib's lines.");
  await click(".side.right button", "Cancel");
  same(git("status", "--porcelain"), "", "the repo is clean at the end");
  await click(".titlebar .dropdown button", "Z axis");
  await shot("project-menu");
  await click(".menu button", "All projects");
  await until("a picture", () => js("return !!document.querySelector('.preview img')"));
  await shot("welcome");
  await js("document.querySelector('.project').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 160, clientY: 160 }))");
  await click(".menu.context button", "Project settings");
  await click(".project-form button", "PETG");
  await click(".project-form button", "Existing repo");
  await text("maker/parts");
  await shot("project-settings-existing");
  await click(".project-form button", "New repo");
  await type(await find('.project-form [aria-label="Repository name"]'), "z-axis-parts");
  await shot("project-settings");
  await click(".project-form button.primary", "Save");
  await until("the dialog to close", () => js("return !document.querySelector('.project-form')"));
  await text("z-axis-parts");
  same(project().materials.join(), "PLA,PETG", "preferred materials are saved");
  await until("the push", () => {
    try {
      return execFileSync("git", ["-C", join(issues, "z-axis-parts.git"), "rev-parse", "main"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() === git("rev-parse", "main");
    } catch {
      return false;
    }
  });
  console.log("ok: a project gets a repo, and its history is sent to it");
  await shot("welcome-repo");
  await click("[aria-label=Settings]");
  await click(".themes button", "Islands Light");
  await until("the light theme", () => js("return document.documentElement.dataset.theme === 'light'"));
  await until("a commit", () => {
    try {
      return execFileSync("git", ["-C", settings, "log", "-1", "--format=%s"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() === "Set appearance.theme to light";
    } catch {
      return false;
    }
  });
  console.log("ok: a theme is applied and committed");
  await click(".settings .see", "See on app");
  await until("the settings to the side", () => js("return !!document.querySelector('.settings-backdrop.aside')"));
  await shot("settings-aside");
  await click(".settings .see", "Back to Settings");
  await until("the settings back", () => js("return !document.querySelector('.settings-backdrop.aside')"));
  console.log("ok: appearance can be seen on the app");
  await shot("settings-light");
  await type(await find(".settings .query input"), "radius");
  await until("only the radius", () => js("return document.querySelectorAll('.settings .option').length === 1"));
  console.log("ok: settings can be searched");
  await type(await find(".settings .query input"), "\uE003");
  await click(".settings nav button", "Updates");
  await text("Installed:");
  await shot("updates");
  await js("document.querySelector('.settings .close').click()");
  await shot("welcome-light");
  await click("[aria-label=Search]");
  await type(await find(".search input"), "z axis\uE007");
  await find(".titlebar .dropdown button", "Z axis");
  console.log("ok: the search opens a project");
  await shot("opened-by-search");
  await click("[aria-label=Issues]");
  await until("the time of the last fetch", () => js("return document.querySelector('.issues .foot [role=status]')?.innerText === 'Fetched just now'"));
  await click(".issues button.primary", "New Issue");
  await type(await find(".issues form input"), "Roll back skips a change");
  await click(".issues .pick");
  await on("POST", "/actions", { actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", duration: 0, x: 200, y: 300 }] }] });
  await until("a framed spot", () => js("return !!document.querySelector('.pick-box')"));
  await shot("issue-pointing");
  const tabAt = await js("const b = [...document.querySelectorAll('[role=tab]')].find((e) => e.innerText === 'Assembly').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2].map(Math.round)");
  await drag(tabAt, tabAt);
  await gone("Click the spot you mean");
  same(await js("return document.querySelector('.issues .place').innerText"), "Header › Assembly", "a click names the spot and does nothing else");
  same(await js("return document.querySelector('[role=tab][aria-selected=true]').innerText"), "Design", "the pointed tab did not open");
  // A real Ctrl+V, with a screenshot on the clipboard.
  const png = join(issues, "shot.png");
  writeFileSync(png, Buffer.from(await on("GET", "/screenshot"), "base64"));
  execFileSync("xclip", ["-selection", "clipboard", "-t", "image/png", "-i", png], { stdio: "ignore" });
  await on("POST", `/element/${(await find(".issues textarea"))[KEY]}/click`, {});
  await on("POST", "/actions", { actions: [{ type: "key", id: "keys", actions: [{ type: "keyDown", value: "\uE009" }, { type: "keyDown", value: "v" }, { type: "keyUp", value: "v" }, { type: "keyUp", value: "\uE009" }] }] });
  await until("the pasted screenshot", () => js("return document.querySelector('.issues .thumb img')?.naturalWidth > 0"));
  console.log("ok: Ctrl+V adds a screenshot");
  // Letters that are tool shortcuts in the Design tab are still letters here.
  await type(await find(".issues textarea"), "Some Words mm");
  same(await js("return document.querySelector('.issues textarea').value"), "Some Words mm", "a description takes every letter");
  await click(".issues .prios button", "High");
  await shot("issue-form");
  await click(".issues button.primary", "Create Issue");
  await text("Sent as #0001");
  same(execFileSync("git", ["-C", remote, "log", "-1", "--format=%s", "issues"], { encoding: "utf8" }).trim(), "File 0001: Roll back skips a change", "an issue is filed on the issues branch");
  await until("the screenshot read back", () => js("return document.querySelector('.issues section .thumb img')?.naturalWidth > 0"));
  same(execFileSync("git", ["-C", remote, "ls-tree", "-r", "--name-only", "issues", "images"], { encoding: "utf8" }).trim(), "images/0001-1.png", "the screenshot is a file on the issues branch");
  await shot("issue-sent");
  await click(".issues button", "Issues");
  await text("Open · 1");
  await shot("issue-list");
  same(await js("const w = innerWidth - document.querySelector('.view3d').getBoundingClientRect().right; return w < 20 && document.querySelector('.view3d canvas').getBoundingClientRect().top < 20"), true, "the view reaches the edges, also under the issues panel");
  await click(".issues .issue-row", "Roll back skips a change");
  await click(".issues button", "Edit");
  await type(await find(".issues form input"), "Roll back skips two changes");
  await js("const s = [...document.querySelectorAll('.issues select')].at(-1); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'done'); s.dispatchEvent(new Event('change', { bubbles: true }))");
  await shot("issue-edit");
  await click(".issues button.primary", "Save Issue");
  await text("Saved to the issues branch");
  same(execFileSync("git", ["-C", remote, "ls-tree", "-r", "--name-only", "issues", "open", "closed"], { encoding: "utf8" }).trim(), "closed/0001-roll-back-skips-a-change.md", "a closed issue moves to closed/");
  await js("document.querySelector('.issues [aria-label=Close]')?.click()");
  await click("[aria-label=Settings]");
  await click(".settings nav button", "Units");
  await js("const s = document.querySelector('.settings select[aria-label=System]'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'imperial'); s.dispatchEvent(new Event('change', { bubbles: true }))");
  await until("inches", () => {
    try {
      return JSON.parse(readFileSync(join(settings, "settings.json"), "utf8"))["units.temperature"] === "fahrenheit";
    } catch {
      return false;
    }
  });
  await shot("units");
  await js("document.querySelector('.settings .close').click()");
  await click("[role=tab]", "Assembly");
  await click(".item button", "Spacer 2");
  await field("X", "1/2");
  await until("half an inch in mm", () => project().parts.some((p) => p.at[0] === "12.7"));
  // The file is written before the window hears of it, and a change sent in between would be from an older one.
  await until("the window to catch up", () => js("return document.querySelector('.titlebar .location').innerText.includes(arguments[0])", git("rev-parse", "--short=7", "HEAD")));
  // And the field draws the saved value a moment after that: typing before it would be overwritten.
  await until("the field to catch up", () => js("return [...document.querySelectorAll('.field')].find((f) => f.firstChild.innerText === 'X')?.querySelector('input').value === '0.5'"));
  await field("X", "20 mm");
  await until("a typed unit", () => project().parts.some((p) => p.at[0] === "20"));
  console.log("ok: lengths are typed in the chosen unit and saved in mm");
  await shot("units-inches");
  // Filament: a spool is added, a part is marked as printed, and the spool has less.
  const spools = () => JSON.parse(readFileSync(join(settings, "spools.json"), "utf8"));
  await click("[aria-label=Filament]");
  await click(".filament button.primary", "Add spool");
  await type(await find(".filament input[aria-label=Name]"), "Orange");
  await shot("spool-new");
  await click(".filament button.primary", "Save");
  await until("the spool on its shelf", () => js("return !!document.querySelector('.filament .shelf img')"));
  same(spools().map((s) => [s.name, s.material, s.net, s.tare, s.scale]), [["Orange", "PLA", 1000, 220, 1220]], "a spool is saved next to the settings");
  await shot("spool-shelf");
  await click(".filament button", "Cards");
  await shot("spool-cards");
  await click(".filament [aria-label='Close filament']");
  await click("[role=tab]", "Print");
  await click(".use button.primary", "Mark as printed");
  await text("taken from Orange");
  same(spools()[0].used.length, 1, "a printed part takes filament from its spool");
  same(spools()[0].used[0].grams > 3, true, "the part and the scrap are both taken");
  await shot("print-filament");
  // A printer: set up on the start screen, then followed there, on its page and from a project.
  const home_ = async () => (await click("[title]:has(.badge)"), await click(".menu button", "All projects"));
  await home_();
  await click(".printer button", "Set up printer");
  await find(".shade .dialog");
  await drag([8, 400], [8, 400]);
  await until("the dialog to close", () => js("return !document.querySelector('.shade')"));
  console.log("ok: a press outside closes a dialog");
  await click(".printer button", "Set up printer");
  await type(await find(".dialog input"), `127.0.0.1:${moonraker.address().port}\uE007`);
  await text("spacer.gcode");
  await text("20 min left");
  await shot("printer-start");
  await click(".printer .who");
  await until("the camera", () => js("return document.querySelector('.camera img')?.naturalWidth > 0"));
  await text("of 40 · Z 4.0 mm");
  await shot("printer-page");
  await click(".printerpage .printer button", "Pause");
  await text("Resume");
  same(printer.asked, ["/printer/print/pause"], "the printer is paused from its page");
  await click(".printerpage button", "Projects");
  await click(".project", "Z axis");
  await until("the printer in the header", () => js("return document.querySelector('.printerchip')?.innerText.includes('50%')"));
  await on("POST", "/actions", { actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions: [
    { type: "pointerMove", duration: 40, origin: { [KEY]: (await find(".printerchip"))[KEY] }, x: 0, y: 0 },
  ] }] });
  await until("the preview", () => js("return !!document.querySelector('.peek .pop canvas') && document.querySelector('.peek .camera img')?.naturalWidth > 0"));
  await shot("printer-peek");
  console.log("ok: the header shows the print, with a preview");
  await click(".printerchip");
  await click(".printerpage button", "Z axis");
  // The app's menus: a real right click, a question, and the change it makes. Last, because
  // WebKit's driver loses the release of the right button and holds it down from then on.
  await click("[role=tab]", "Design");
  const rightClick = async (css, t) => {
    const element = await find(css, t);
    await on("POST", "/actions", { actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions: [
      { type: "pointerMove", duration: 0, origin: { [KEY]: element[KEY] }, x: 0, y: 0 },
      { type: "pointerDown", button: 2 },
      { type: "pointerUp", button: 2 },
    ] }] });
  };
  await rightClick(".side .item", "Spacer 1");
  await click(".menu.context button", "Rename");
  await type(await find(".dialog input"), "washer\uE007");
  await text("Rename Spacer 1 to washer");
  same(project().parts.some((p) => p.name === "washer"), true, "a part is renamed from its menu");
  await press("Roll back");
  await text("Roll back: Rename Spacer 1");
  const free = await js("const b = document.querySelector('.view .canvas').getBoundingClientRect(); return [b.x + b.width / 2, b.bottom - 120].map(Math.round)");
  await on("POST", "/actions", { actions: [{ type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions: [
    { type: "pointerMove", duration: 0, x: free[0], y: free[1] },
    { type: "pointerDown", button: 2 },
    { type: "pointerUp", button: 2 },
  ] }] });
  await find(".menu.context button", "Zoom to fit");
  await shot("view-menu");
  await keys("\uE00C");
  await until("the menu to close", () => js("return !document.querySelector('.menu.context')"));
  console.log("ok: the 3D view has a menu");

  // Folders in the parts list. The events are made here, since the driver's right button now sticks.
  const fire = async (css, t, type) =>
    js("arguments[0].dispatchEvent(new (arguments[1] === 'contextmenu' ? MouseEvent : DragEvent)(arguments[1], { bubbles: true, cancelable: true, clientX: 100, clientY: 300, dataTransfer: new DataTransfer() }))", await find(css, t), type);
  const washer = project().parts.find((p) => p.name === "Spacer 1").id;
  await fire(".parts .item", "Spacer 1", "contextmenu");
  await click(".menu.context button", "Add selection to folder");
  await type(await find(".dialog input"), "spares\uE007");
  await find(".parts .item.on", "spares");
  same(project().outline[0].items ?? project().outline.find((n) => n.items).items, [washer], "a part is put in a new folder");
  await fire(".parts .item", "spares", "contextmenu");
  await click(".menu.context button", "Material");
  await click(".menu.context button", "PETG");
  await until("the material", () => project().parts.find((p) => p.id === washer).material === "PETG");
  await text("Make Spacer 1 of PETG");
  const other = project().parts.find((p) => p.id !== washer);
  await fire(".parts .item", other.name, "dragstart");
  await fire(".parts .item", "spares", "dragover");
  await fire(".parts .item", "spares", "drop");
  await until("the drop", () => project().outline.find((n) => n.items).items.includes(other.id));
  await text("Arrange the parts");
  await shot("folders");
  await fire(".parts .item", "spares", "contextmenu");
  await click(".menu.context button", "Unpack folder");
  await until("the unpack", () => !project().outline?.some((n) => n.items));
  await text("Remove folder spares");
  console.log("ok: folders group parts and change them together");

  await click('[aria-label="Design tools"] [aria-label="More Curve tools"]');
  await click(".menu button", "Helix");
  await click("button.primary", "Accept");
  await find(".side .item", "Helix 1");
  await click('[aria-label="Design tools"] [aria-label="More Surface tools"]');
  await click(".menu button", "Offset surface");
  await click(".side .item button", "Wide carriage");
  await find(".picks .item", "Wide carriage");
  await shot("surface-pick");
  await click("button.primary", "Accept");
  await find(".side .item", "Offset surface 1");
  same(project().bodies.map((b) => b.tool), ["helix", "offsetSurface"], "curves and surfaces are saved");
  await shot("bodies");
  console.log("ok: a helix and an offset surface");

  await click('[aria-label="Design tools"] [aria-label="More Sheet metal tools"]');
  await click(".menu button", "Sheet metal");
  await click(".side .item button", "Sketch 1");
  const sheets = project().parts.length;
  await click("button.primary", "Accept");
  await until("a sheet metal part is saved", () => project().parts.length > sheets);
  await find(".side .item", project().parts.at(-1).name);
  same(project().parts.at(-1).features[0].kind, "sheetMetal", "a sheet metal part is saved");
  // The window hears of the change a moment after the file is written.
  await until("the window to catch up", () => js("return document.querySelector('.titlebar .location').innerText.includes(arguments[0])", git("rev-parse", "--short=7", "HEAD")));
  await click('[aria-label="Design tools"] [aria-label="More Frame tools"]');
  await click(".menu button", "Frame");
  await click(".side .item button", "Sketch 1");
  const frames = project().parts.length;
  await click("button.primary", "Accept");
  await until("a frame is saved", () => project().parts.length > frames);
  await find(".side .item", project().parts.at(-1).name);
  same(project().parts.at(-1).features[0].kind, "frame", "a frame is saved");
  // The window hears of the change a moment after the file is written.
  await until("the window to catch up", () => js("return document.querySelector('.titlebar .location').innerText.includes(arguments[0])", git("rev-parse", "--short=7", "HEAD")));
  await text("Cut list");
  await shot("fabrication");
  console.log("ok: sheet metal and a frame");

  // A reference image from the clipboard, laid on a plane and scaled to a known size.
  if (await js("return !!document.querySelector('.issues')")) await click('button[aria-label="Close issues"]');
  await until("the window to catch up", () => js("return document.querySelector('.titlebar .location').innerText.includes(arguments[0])", git("rev-parse", "--short=7", "HEAD")));
  const reference = join(issues, "reference.png");
  writeFileSync(reference, Buffer.from(await on("GET", "/screenshot"), "base64"));
  execFileSync("xclip", ["-selection", "clipboard", "-t", "image/png", "-i", reference], { stdio: "ignore" });
  await js("document.activeElement?.blur()");
  await on("POST", "/actions", { actions: [{ type: "key", id: "keys", actions: [{ type: "keyDown", value: "\uE009" }, { type: "keyDown", value: "v" }, { type: "keyUp", value: "v" }, { type: "keyUp", value: "\uE009" }] }] });
  await click(".side.right button", "Front plane");
  await until("the image is saved", () => project().images?.length);
  same(git("ls-files", "images"), project().images[0].file, "a pasted image is committed with the project");
  await find(".side .item", "Pasted image");
  await until("its handles", () => js("return !!document.querySelector('.picture-handles polygon') && document.querySelector('.side .thumb')?.naturalWidth > 0"));
  await pause(600);
  await shot("reference-image");
  await click(".side.right button", "Calibrate size");
  await pause(600);
  const [cx, cy] = await js("const b = document.querySelector('.picture-handles polygon').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2].map(Math.round)");
  await drag([cx - 100, cy], [cx - 100, cy]);
  await drag([cx + 100, cy], [cx + 100, cy]);
  await type(await find(".side.right input[aria-label='Real distance']"), "50");
  await click(".side.right button.primary", "Scale");
  await until("the image is scaled", () => project().images[0].w !== 100);
  console.log("ok: an image is calibrated");

  // Settings > Sync, with a folder in place of the repository.
  // Typed keys lose their capitals here, so the path has none.
  const shared = `/tmp/tierra-e2e-shared-${process.pid}.git`;
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", shared]);
  await click('button[aria-label="Settings"]');
  await click(".settings nav button", "Sync");
  await type(await find(".settings input[aria-label='Repository address']"), shared);
  await click('.settings [aria-label="Sync settings and projects"]');
  await until("the sync", () => js("return document.querySelector('.settings [role=status]')?.innerText.includes('Up to date')"));
  const stored = execFileSync("git", ["-C", shared, "ls-tree", "--name-only", "main"]).toString();
  same(stored.includes("projects.json"), true, "the project list is sent");
  await shot("sync");
  console.log("ok: settings sync");

  console.log("all passed");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (session) await on("DELETE", "").catch(() => {});
  driver.kill();
  moonraker.closeAllConnections();
  moonraker.close();
  rmSync(home, { recursive: true, force: true });
  rmSync(settings, { recursive: true, force: true });
  rmSync(issues, { recursive: true, force: true });
  rmSync(`/tmp/tierra-e2e-shared-${process.pid}.git`, { recursive: true, force: true });
}
