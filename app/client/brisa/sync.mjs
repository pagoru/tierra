/**
 * Brings Brisa's editor files up to date: `npm run sync-brisa [repository or folder]`.
 * A file that Tierra edited is merged three ways, from the commit in brisa.json.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const record = JSON.parse(readFileSync(here("brisa.json"), "utf8"));
const from = process.argv[2] ?? record.repository;

const work = mkdtempSync(join(tmpdir(), "brisa-"));
const repo = join(work, "repo");
const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1e8 });
const conflicts = [];
try {
  execFileSync("git", ["clone", "--quiet", "--no-checkout", from, repo], { stdio: "inherit" });
  const commit = git("rev-parse", "HEAD").trim();
  // Brisa checks its own types with other settings than Tierra's; Tierra's own code is still checked against them.
  const top = (file) => (file.endsWith(".ts") ? "// @ts-nocheck: from Brisa, see ../sync.mjs\n" : "");
  const at = (version, file) => {
    try {
      return top(file) + execFileSync("git", ["-C", repo, "show", `${version}:${record.folder}/${file}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return undefined;
    }
  };
  for (const file of record.files) {
    const next = at(commit, file);
    if (next === undefined) throw new Error(`Brisa no longer has ${record.folder}/${file}: update brisa.json`);
    const path = here(file);
    const mine = existsSync(path) ? readFileSync(path, "utf8") : undefined;
    const base = record.commit && at(record.commit, file);
    if (mine === undefined || mine === base) {
      writeFileSync(path, next);
      continue;
    }
    if (mine === next) continue;
    if (base === undefined) throw new Error(`${file} differs from Brisa and there is no commit to merge from`);
    writeFileSync(join(work, "base"), base);
    writeFileSync(join(work, "next"), next);
    const merged = spawnSync("git", ["merge-file", "-L", "tierra", "-L", "before", "-L", "brisa", path, join(work, "base"), join(work, "next")]);
    if (merged.status !== 0) conflicts.push(file);
  }
  const before = record.commit;
  record.commit = commit;
  writeFileSync(here("brisa.json"), `${JSON.stringify(record, null, 2)}\n`);
  console.log(before === commit ? `Already at ${commit}` : `Brisa ${before || "(none)"} -> ${commit}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
if (conflicts.length) {
  console.error(`Fix the conflicts in: ${conflicts.join(", ")}`);
  process.exitCode = 1;
}
