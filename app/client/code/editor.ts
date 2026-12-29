/** Brisa's editor (../brisa) over the script language service: its colors, completion dialog, type cards and parameter hints. */
import { acceptCompletion, autocompletion, type Completion, type CompletionContext } from "@codemirror/autocomplete";
import { indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { indentUnit } from "@codemirror/language";
import { linter, lintGutter } from "@codemirror/lint";
import { Prec } from "@codemirror/state";
import { EditorView, hoverTooltip, keymap, tooltips } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { completionPanel, type PanelOption } from "../brisa/editor/completionPanel";
import { renderInfo } from "../brisa/editor/hover";
import { guardHovers } from "../brisa/editor/hoverGuard";
import { signatureHelp } from "../brisa/editor/signature";
import { darcula } from "../brisa/editor/theme";
import type { Change, Entry, Span } from "./check.worker";
import { ask } from "./service";

/** A letter and a color per kind of name, as in Brisa's completion dialog. */
const KINDS: Record<string, [string, string]> = {
  method: ["m", "orange"], function: ["f", "orange"], "local function": ["f", "orange"],
  property: ["p", "purple"], getter: ["p", "purple"], setter: ["p", "purple"],
  var: ["v", "react"], let: ["v", "react"], const: ["c", "react"], "local var": ["v", "react"], parameter: ["p", "react"],
  class: ["C", "blue"], interface: ["I", "green"], type: ["T", "green"], "type parameter": ["T", "green"],
  module: ["M", "gray"], alias: ["a", "gray"],
};

export function icon(completion: Completion) {
  const [letter, color] = KINDS[(completion as PanelOption).kind ?? ""] ?? ["", ""];
  const node = document.createElement("span");
  node.className = letter ? "cm-kind" : "cm-kind none";
  node.textContent = letter;
  if (color) node.style.setProperty("--kind", `var(--icon-${color})`);
  return node;
}

const apply = (view: EditorView, edits: Change[]) => view.dispatch({ changes: edits, userEvent: "input" });

/** The popups are drawn outside their card, which would clip them. */
function popups() {
  return document.querySelector<HTMLElement>(".editor-popups") ?? document.body.appendChild(Object.assign(document.createElement("div"), { className: "editor-popups" }));
}

function diagnosticCard(d: { error: boolean; message: string; code: number }) {
  const dom = document.createElement("div");
  const head = dom.appendChild(Object.assign(document.createElement("div"), { className: "cm-diag-head" }));
  for (const [text, name] of [[d.error ? "Error" : "Warning", "cm-diag-badge cm-diag-sev"], [`TS${d.code}`, "cm-diag-badge"]]) {
    head.appendChild(Object.assign(document.createElement("span"), { className: name, textContent: text }));
  }
  dom.appendChild(Object.assign(document.createElement("div"), { textContent: d.message }));
  return dom;
}

export type Problem = { from: number; line: number; message: string };

export type Options = {
  file: string;
  /** All the scripts as they are now. */
  files: () => Record<string, string>;
  onChange: (text: string) => void;
  onSave: () => void;
  onCursor: (line: number, column: number) => void;
  onProblems: (problems: Problem[]) => void;
  onDefinition: (found: Span) => void;
  onUsages: (found: Span[]) => void;
  onRename: (view: EditorView) => void;
};

export function format(view: EditorView, { file, files }: Pick<Options, "file" | "files">) {
  const doc = view.state.doc;
  void ask("format", files(), file).then((edits) => view.state.doc === doc && apply(view, edits));
  return true;
}

export function setup(options: Options) {
  const { file, files } = options;
  const complete = async (context: CompletionContext) => {
    const word = context.matchBefore(/[\w$]*/)!;
    const before = context.state.sliceDoc(Math.max(0, word.from - 1), word.from);
    if (!context.explicit && word.from === word.to && !['.', '"', "'", "{"].includes(before)) return null;
    const pos = context.pos;
    const all = files();
    const found = await ask("complete", all, file, pos);
    const resolve = (e: Entry) => ask("resolve", all, file, pos, e);
    return {
      from: word.from,
      validFor: /^[\w$]*$/,
      options: found.map((e): PanelOption => ({
        label: e.label,
        kind: e.kind,
        boost: e.sort < "15" ? 1 : 0,
        detail: e.source ? ` from "${e.source}"` : e.detail,
        returns: e.returns,
        // For the side of the dialog.
        docs: () => resolve(e).then((r) => r && renderInfo(r.info)),
        apply: e.source
          ? (view, _, from, to) =>
              void resolve(e).then((r) => {
                const set = view.state.changes([{ from, to, insert: e.label }, ...(r?.imports ?? [])]);
                view.dispatch({ changes: set, selection: { anchor: set.mapPos(to, 1) }, userEvent: "input.complete" });
              })
          : undefined,
      })),
    };
  };
  const definition = (view: EditorView, pos = view.state.selection.main.head) => {
    void ask("definition", files(), file, pos).then((found) => found && options.onDefinition(found));
    return true;
  };
  return [
    Prec.highest(keymap.of([{ key: "Tab", run: acceptCompletion }])),
    keymap.of([
      { key: "Mod-s", preventDefault: true, run: () => (options.onSave(), true) },
      { key: "Mod-Alt-l", preventDefault: true, run: (view) => format(view, options) },
      // Ctrl+Alt+L locks the screen on some desktops.
      { key: "Shift-Alt-f", preventDefault: true, run: (view) => format(view, options) },
      { key: "F12", run: (view) => definition(view) },
      { key: "Mod-b", run: (view) => definition(view) },
      { key: "Alt-F7", run: (view) => (void ask("references", files(), file, view.state.selection.main.head).then(options.onUsages), true) },
      { key: "F2", run: (view) => (options.onRename(view), true) },
      { key: "Shift-F6", run: (view) => (options.onRename(view), true) },
      indentWithTab,
    ]),
    basicSetup,
    javascript({ typescript: true }),
    indentUnit.of("  "),
    darcula(file),
    EditorView.lineWrapping,
    tooltips({ parent: popups() }),
    completionPanel(icon),
    autocompletion({ override: [complete], icons: false, tooltipClass: () => "cm-webstorm cm-native-hidden" }),
    signatureHelp((_, pos) => ask("signature", files(), file, pos)),
    lintGutter(),
    linter(
      async (view) => {
        const doc = view.state.doc;
        const found = await ask("check", files(), file);
        // After more typing the offsets are old; the next check is already on its way.
        if (view.state.doc !== doc) return [];
        const at = (n: number) => Math.min(n, doc.length);
        options.onProblems(found.map((d) => ({ from: at(d.from), line: doc.lineAt(at(d.from)).number, message: d.message })));
        return found.map((d) => ({
          from: at(d.from),
          to: at(d.to),
          severity: d.error ? ("error" as const) : ("warning" as const),
          message: d.message,
          renderMessage: () => diagnosticCard(d),
          actions: d.fixes.map((f) => ({ name: f.name, apply: (to: EditorView) => apply(to, f.changes) })),
        }));
      },
      { delay: 400 },
    ),
    hoverTooltip(async (_, pos) => {
      const info = await ask("hover", files(), file, pos);
      return info && { pos: info.from, end: info.to, create: () => ({ dom: renderInfo(info) }) };
    }),
    EditorView.domEventHandlers({
      mousedown: (event, view) => {
        const pos = (event.ctrlKey || event.metaKey) && view.posAtCoords({ x: event.clientX, y: event.clientY });
        return typeof pos === "number" && definition(view, pos);
      },
    }),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) options.onChange(u.state.doc.toString());
      if (u.docChanged || u.selectionSet) {
        const head = u.state.selection.main.head;
        const line = u.state.doc.lineAt(head);
        options.onCursor(line.number, head - line.from + 1);
      }
    }),
  ];
}

/** Drops the view's popups with it. */
export function createEditor(parent: HTMLElement, doc: string, options: Options) {
  const view = new EditorView({ parent, doc, extensions: setup(options) });
  const release = guardHovers(view);
  return { view, destroy: () => (release(), view.destroy()) };
}
