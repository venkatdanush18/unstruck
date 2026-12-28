import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { browserCandidates, browserCommand, exitCodes, findBrowser } from "../launch.mjs";

const launcher = fileURLToPath(new URL("../launch.mjs", import.meta.url));
const windows = { ProgramFiles: "C:\\Program Files", "ProgramFiles(x86)": "C:\\Program Files (x86)", LOCALAPPDATA: "C:\\Users\\me\\AppData\\Local" };

test("finds Chrome first and Edge second on Windows", () => {
  const chrome = "C:\\Users\\me\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe";
  const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
  const find = (...installed) => findBrowser({ platform: "win32", env: windows, home: "", exists: (file) => installed.includes(file) });
  assert.equal(find(chrome, edge), chrome);
  assert.equal(find(edge), edge);
  assert.equal(find(), null);
});

test("looks in both Applications folders on macOS", () => {
  const files = browserCandidates("darwin", {}, "/Users/me");
  assert.ok(files.includes("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"));
  assert.ok(files.includes("/Users/me/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"));
});

test("opens Mac apps through macOS and everything else directly", () => {
  const url = "http://127.0.0.1:4174/";
  const options = [`--app=${url}`, "--start-fullscreen"];
  assert.deepEqual(browserCommand("darwin", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", url), { command: "/usr/bin/open", args: ["-na", "/Applications/Google Chrome.app", "--args", ...options], waits: true });
  assert.deepEqual(browserCommand("darwin", "/opt/browser", url), { command: "/opt/browser", args: options, waits: false });
  assert.deepEqual(browserCommand("win32", "C:\\chrome.exe", url), { command: "C:\\chrome.exe", args: options, waits: false });
});

test("explains a missing browser and uses the documented exit code", async () => {
  const child = spawn(process.execPath, [launcher], { env: { ...process.env, RESONANCE_BROWSER: "/missing/browser" } });
  let message = "";
  child.stderr.on("data", (chunk) => { message += chunk; });
  assert.equal(await new Promise((resolve) => child.once("close", resolve)), exitCodes.noBrowser);
  assert.match(message, /does not exist/);
});

test("starts the server and opens the browser on it", { skip: process.platform === "win32" && "uses a shell script as a stand-in browser" }, async () => {
  const folder = mkdtempSync(join(tmpdir(), "resonance-launch-"));
  const browser = join(folder, "browser");
  const opened = join(folder, "opened");
  writeFileSync(browser, `#!/bin/sh\necho "$@" > "${opened}"\n`, { mode: 0o755 });
  const child = spawn(process.execPath, [launcher], { env: { ...process.env, RESONANCE_BROWSER: browser } });
  try {
    await new Promise((resolve, reject) => {
      child.stdout.once("data", resolve);
      child.once("exit", (code) => reject(new Error(`launcher stopped with ${code}`)));
    });
    for (let wait = 0; wait < 40 && !(existsSync(opened) && readFileSync(opened, "utf8")); wait += 1) await new Promise((resolve) => setTimeout(resolve, 50));
    const url = readFileSync(opened, "utf8").match(/--app=(http:\S+)/)[1];
    assert.match(await (await fetch(url)).text(), /<title>Unstruck/);
  } finally {
    child.kill();
    rmSync(folder, { recursive: true, force: true });
  }
});

test("the Windows starter uses Windows line endings", () => {
  const text = readFileSync(new URL("../Start Unstruck.bat", import.meta.url), "utf8");
  assert.equal(text.split("\n").length - 1, text.split("\r\n").length - 1);
});
