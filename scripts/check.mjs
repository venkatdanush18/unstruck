// Runs `node --check` on every JavaScript file in the project (skips build output and vendored code).
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const skipped = new Set(["dist", "out", "node_modules", "vendor", ".git"]);

function findScripts(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (skipped.has(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return findScripts(path);
    return /\.[cm]?js$/.test(entry.name) ? [path] : [];
  });
}

let failures = 0;
const files = findScripts(root);
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    failures += 1;
    console.error(`FAIL ${relative(root, file)}\n${result.stderr}`);
  } else console.log(`ok   ${relative(root, file)}`);
}
console.log(`${files.length - failures} of ${files.length} files passed`);
process.exit(failures ? 1 : 0);
