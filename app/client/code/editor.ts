/** CodeMirror set up like Brisa's editor: Darcula colors, types on hover, completion and errors. */
import { autocompletion, type CompletionContext } from "@codemirror/autocomplete";
import { indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { linter, lintGutter } from "@codemirror/lint";
import { Prec } from "@codemirror/state";
import { EditorView, hoverTooltip, keymap } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { ask } from "./service";

const colors = HighlightStyle.define([
  { tag: [t.keyword, t.bool, t.null, t.self], color: "#cc7832" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "#6a8759" },
  { tag: t.number, color: "#6897bb" },
  { tag: [t.comment, t.docComment], color: "#808080" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName))], color: "#ffc66d" },
  { tag: t.propertyName, color: "#9876aa" },
  { tag: [t.typeName, t.className], color: "#b8d7a3" },
]);

const look = EditorView.theme(
  {
    "&": { height: "100%", color: "#a9b7c6", backgroundColor: "transparent", fontSize: "13px" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": { fontFamily: '"JetBrains Mono", ui-monospace, monospace', lineHeight: "1.6" },
    ".cm-content": { caretColor: "#fff" },
    ".cm-cursor": { borderLeftColor: "#fff", borderLeftWidth: "2px" },
    ".cm-gutters": { backgroundColor: "transparent", color: "#606366", border: "none" },
    ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "#ffffff0a" },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "#214283" },
    ".cm-tooltip": { backgroundColor: "#393b40", border: "1px solid #55585f", borderRadius: "8px", color: "#dfe1e5" },
    ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "#214283" },
    ".type-info": { maxWidth: "560px", maxHeight: "260px", overflow: "auto", padding: "8px 10px", whiteSpace: "pre-wrap", userSelect: "text" },
  },
  { dark: true },
);

/** What TypeScript calls a name, as the icons of the completion list know it. */
const ICONS: Record<string, string> = {
  keyword: "keyword", const: "constant", let: "variable", var: "variable", "local var": "variable", parameter: "variable",
  function: "function", "local function": "function", method: "method", property: "property", type: "type", interface: "interface",
  class: "class", module: "namespace", alias: "variable",
};

type Options = {
  file: string;
  /** All the scripts as they are now. */
  files: () => Record<string, string>;
  onChange: (text: string) => void;
  onSave: () => void;
};

export function setup({ file, files, onChange, onSave }: Options) {
  const complete = async (context: CompletionContext) => {
    const word = context.matchBefore(/[\w$]*/)!;
    const before = context.state.sliceDoc(Math.max(0, word.from - 1), word.from);
    if (!context.explicit && word.from === word.to && !['.', '"', "'", "{"].includes(before)) return null;
    const found = await ask("complete", files(), file, context.pos);
    return {
      from: word.from,
      validFor: /^[\w$]*$/,
      options: found.map((e) => ({ label: e.label, type: ICONS[e.kind], boost: e.sort < "15" ? 1 : 0 })),
    };
  };
  return [
    basicSetup,
    javascript({ typescript: true }),
    indentUnit.of("  "),
    look,
    Prec.high(syntaxHighlighting(colors)),
    autocompletion({ override: [complete] }),
    lintGutter(),
    linter(
      async (view) => {
        const length = view.state.doc.length;
        const found = await ask("check", files(), file);
        return found.map((d) => ({ from: Math.min(d.from, length), to: Math.min(d.to, length), severity: "error" as const, message: d.message }));
      },
      { delay: 400 },
    ),
    hoverTooltip(async (_, pos) => {
      const info = await ask("hover", files(), file, pos);
      if (!info) return null;
      return {
        pos: info.from,
        end: info.to,
        create() {
          const dom = document.createElement("div");
          dom.className = "type-info";
          dom.textContent = info.docs ? `${info.type}\n\n${info.docs}` : info.type;
          return { dom };
        },
      };
    }),
    keymap.of([indentWithTab, { key: "Mod-s", preventDefault: true, run: () => (onSave(), true) }]),
    EditorView.updateListener.of((u) => u.docChanged && onChange(u.state.doc.toString())),
  ];
}
