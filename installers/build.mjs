// Makes the downloads. `node build.mjs` builds for this computer; `node build.mjs --win --linux` picks systems.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const cli = fileURLToPath(new URL("node_modules/electron-builder/cli.js", import.meta.url));
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2), "--publish", "never", `-c.extraMetadata.version=${version}`], { cwd: here, stdio: "inherit" });
process.exit(result.status ?? 1);
