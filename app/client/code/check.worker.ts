/** The TypeScript language service for the scripts, off the window's thread. The same checks as tsconfig.json. */
import ts from "typescript";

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

const say = (message: string | ts.DiagnosticMessageChain) => ts.flattenDiagnosticMessageText(message, "\n");
const doc = (parts?: ts.SymbolDisplayPart[]) => ts.displayPartsToString(parts);

const answers = {
  check(path: string) {
    return [...service.getSyntacticDiagnostics(path), ...service.getSemanticDiagnostics(path)].map((d) => ({
      from: d.start ?? 0,
      to: (d.start ?? 0) + (d.length ?? 0),
      message: say(d.messageText),
      line: d.file && d.start !== undefined ? d.file.getLineAndCharacterOfPosition(d.start).line + 1 : 1,
    }));
  },
  complete(path: string, pos: number) {
    const found = service.getCompletionsAtPosition(path, pos, {});
    return (found?.entries ?? []).slice(0, 300).map((e) => ({ label: e.name, kind: e.kind, sort: e.sortText }));
  },
  hover(path: string, pos: number) {
    const info = service.getQuickInfoAtPosition(path, pos);
    return info && { from: info.textSpan.start, to: info.textSpan.start + info.textSpan.length, type: doc(info.displayParts), docs: doc(info.documentation) };
  },
};

export type Answers = typeof answers;

onmessage = ({ data }: MessageEvent<{ id: number; files: Record<string, string>; method: keyof Answers; file: string; pos: number }>) => {
  update(data.files);
  postMessage({ id: data.id, result: answers[data.method](`/scripts/${data.file}`, data.pos) });
};
