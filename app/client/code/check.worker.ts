/** The TypeScript language service for the scripts, off the window's thread. The same checks as tsconfig.json. */
import ts from "typescript";
import type { Info } from "../brisa/editor/hover";
import type { Signature } from "../brisa/editor/signature";

const libs = import.meta.glob("../../../node_modules/typescript/lib/lib.{es,decorators}*.d.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const texts = new Map<string, { text: string; version: number }>();
for (const [path, text] of Object.entries(libs)) texts.set(`/lib/${path.split("/").pop()}`, { text, version: 0 });

const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2023,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ["lib.es2023.d.ts"],
  types: [],
  strict: true,
  noEmit: true,
  allowImportingTsExtensions: true,
};

const service = ts.createLanguageService({
  getCompilationSettings: () => options,
  getScriptFileNames: () => [...texts.keys()].filter((path) => path.startsWith("/scripts/")),
  getScriptVersion: (path) => String(texts.get(path)?.version ?? 0),
  getScriptSnapshot: (path) => {
    const file = texts.get(path);
    return file && ts.ScriptSnapshot.fromString(file.text);
  },
  getCurrentDirectory: () => "/scripts",
  getDefaultLibFileName: () => "/lib/lib.es2023.d.ts",
  fileExists: (path) => texts.has(path),
  readFile: (path) => texts.get(path)?.text,
});

/** The scripts as they are now, saved or not. */
function update(files: Record<string, string>) {
  for (const path of [...texts.keys()]) if (path.startsWith("/scripts/") && !(path.slice(9) in files)) texts.delete(path);
  for (const [name, text] of Object.entries(files)) {
    const path = `/scripts/${name}`;
    const old = texts.get(path);
    if (old?.text !== text) texts.set(path, { text, version: (old?.version ?? 0) + 1 });
  }
}

const format: ts.FormatCodeSettings = {
  indentSize: 2,
  tabSize: 2,
  convertTabsToSpaces: true,
  insertSpaceAfterCommaDelimiter: true,
  insertSpaceBeforeAndAfterBinaryOperators: true,
  insertSpaceAfterKeywordsInControlFlowStatements: true,
  insertSpaceAfterOpeningAndBeforeClosingNonemptyBraces: true,
  semicolons: ts.SemicolonPreference.Insert,
};
const preferences: ts.UserPreferences = { includeCompletionsForModuleExports: true, includeCompletionsWithInsertText: true };

export type Change = { from: number; to: number; insert: string };
export type Span = { file: string; from: number; to: number; line: number; code: string };
export type Entry = { label: string; kind: string; sort: string; source?: string; data?: ts.CompletionEntryData; detail?: string; returns?: string };
export type Symbol = { name: string; kind: string; at: number; depth: number };

const say = (message: string | ts.DiagnosticMessageChain) => ts.flattenDiagnosticMessageText(message, "\n");
const join = (parts?: ts.SymbolDisplayPart[]) => ts.displayPartsToString(parts);
const pairs = (parts: ts.SymbolDisplayPart[]) => parts.map((p): [string, string] => [p.text, p.kind]);
const tagsOf = (tags?: ts.JSDocTagInfo[]) => tags?.map((t) => ({ name: t.name, text: join(t.text) }));
const changes = (edits: readonly ts.TextChange[]): Change[] => edits.map((c) => ({ from: c.span.start, to: c.span.start + c.span.length, insert: c.newText }));

/** Where a span is, with its line of code. */
function span(path: string, at: ts.TextSpan): Span {
  const text = texts.get(path)?.text ?? "";
  const line = text.slice(0, at.start).split("\n").length;
  return { file: path.slice(9), from: at.start, to: at.start + at.length, line, code: (text.split("\n")[line - 1] ?? "").trim() };
}

const answers = {
  check(path: string) {
    return [...service.getSyntacticDiagnostics(path), ...service.getSemanticDiagnostics(path), ...service.getSuggestionDiagnostics(path).filter((d) => d.reportsUnnecessary)].map((d) => {
      const from = d.start ?? 0;
      const to = from + (d.length ?? 0);
      return {
        from,
        to,
        code: d.code,
        error: d.category === ts.DiagnosticCategory.Error,
        message: say(d.messageText),
        fixes: service
          .getCodeFixesAtPosition(path, from, to, [d.code], format, preferences)
          .slice(0, 3)
          .map((f) => ({ name: f.description, changes: changes(f.changes.flatMap((c) => (c.fileName === path ? c.textChanges : []))) })),
      };
    });
  },
  complete(path: string, pos: number): Entry[] {
    const found = service.getCompletionsAtPosition(path, pos, preferences);
    const typed = /[\w$]*$/.exec((texts.get(path)?.text ?? "").slice(0, pos))![0].toLowerCase();
    return (found?.entries ?? [])
      // Of the names that need an import, only those of the script API.
      .filter((e) => !e.source || (e.source === "tierra" && typed && e.name.toLowerCase().startsWith(typed[0]!)))
      .slice(0, 300)
      .map((e) => {
        const member = found!.isMemberCompletion ? join(service.getCompletionEntryDetails(path, pos, e.name, format, e.source, preferences, e.data)?.displayParts) : "";
        const method = /^\(method\) [^(]*\((.*)\): ([^\n]+)$/s.exec(member);
        const args = method?.[1]!.replace(/\s+/g, " ");
        return { label: e.name, kind: e.kind, sort: e.sortText, source: e.source, data: e.data, detail: args === undefined ? undefined : `(${args.length > 28 ? "…" : args})`, returns: method?.[2] };
      });
  },
  /** The docs of one suggestion, and the import it needs. */
  resolve(path: string, pos: number, _: unknown, entry?: Entry) {
    const found = entry && service.getCompletionEntryDetails(path, pos, entry.label, format, entry.source, preferences, entry.data);
    if (!found) return null;
    const info: Info = { from: pos, to: pos, code: join(found.displayParts), parts: pairs(found.displayParts), docs: join(found.documentation), tags: tagsOf(found.tags) };
    return { info, imports: changes(found.codeActions?.[0]?.changes[0]?.textChanges ?? []) };
  },
  hover(path: string, pos: number): Info | null {
    const info = service.getQuickInfoAtPosition(path, pos);
    if (!info) return null;
    const parts = info.displayParts ?? [];
    return { from: info.textSpan.start, to: info.textSpan.start + info.textSpan.length, code: join(parts), parts: pairs(parts), docs: join(info.documentation), tags: tagsOf(info.tags) };
  },
  signature(path: string, pos: number): Signature | null {
    const help = service.getSignatureHelpItems(path, pos, {});
    if (!help) return null;
    return {
      from: help.applicableSpan.start,
      selected: help.selectedItemIndex,
      argument: help.argumentIndex,
      items: help.items.map((item) => ({
        prefix: pairs(item.prefixDisplayParts),
        separator: join(item.separatorDisplayParts),
        suffix: pairs(item.suffixDisplayParts),
        params: item.parameters.map((p) => ({ parts: pairs(p.displayParts), docs: join(p.documentation) })),
        docs: join(item.documentation),
      })),
    };
  },
  definition(path: string, pos: number) {
    const found = service.getDefinitionAtPosition(path, pos)?.[0];
    return found ? span(found.fileName, found.textSpan) : null;
  },
  references(path: string, pos: number) {
    return (service.getReferencesAtPosition(path, pos) ?? []).filter((r) => r.fileName !== "/scripts/tierra.d.ts").map((r) => span(r.fileName, r.textSpan));
  },
  /** The name at `pos` and every place of it in this file; nothing for a name that is not the script's own. */
  rename(path: string, pos: number) {
    const info = service.getRenameInfo(path, pos, { allowRenameOfImportPath: false });
    if (!info.canRename) return null;
    const spots = service.findRenameLocations(path, pos, false, false, {}) ?? [];
    return { name: info.displayName, from: info.triggerSpan.start, spots: spots.filter((s) => s.fileName === path).map((s) => ({ from: s.textSpan.start, to: s.textSpan.start + s.textSpan.length })) };
  },
  format(path: string) {
    return changes(service.getFormattingEditsForDocument(path, format));
  },
  outline(path: string): Symbol[] {
    const found: Symbol[] = [];
    const walk = (node: ts.NavigationTree, depth: number) =>
      node.childItems?.forEach((child) => {
        if (child.kind === ts.ScriptElementKind.alias) return;
        found.push({ name: child.text, kind: child.kind, at: (child.nameSpan ?? child.spans[0]!).start, depth });
        if (depth < 2) walk(child, depth + 1);
      });
    if (texts.has(path)) walk(service.getNavigationTree(path), 0);
    return found.slice(0, 100);
  },
};

export type Answers = typeof answers;

type Ask = { id: number; files: Record<string, string>; method: keyof Answers; file: string; pos: number; extra?: Entry };

onmessage = ({ data }: MessageEvent<Ask>) => {
  update(data.files);
  const answer = answers[data.method] as (path: string, pos: number, _?: unknown, extra?: Entry) => unknown;
  postMessage({ id: data.id, result: answer(`/scripts/${data.file}`, data.pos, undefined, data.extra) });
};
