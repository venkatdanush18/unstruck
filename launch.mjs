// Starts Unstruck on Windows, macOS or Linux: finds a browser, starts the local server and opens the app.
//   node launch.mjs               keeps running until you close the window
//   node launch.mjs --background  starts the server in the background and exits (used by the macOS app)
// Set RESONANCE_BROWSER to the full path of a Chromium browser to use that one.
import { spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { get } from "node:http";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The ports the original macOS app used. Keep them: browsers store saved setups separately for each port.
export const ports = [4174, 4175, 4176, 4177, 4178, 4179];
// main.m turns the same numbers into macOS messages.
export const exitCodes = { oldNode: 11, noBrowser: 12, noPort: 13, serverFailed: 14, browserFailed: 15 };

class LaunchError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function browserCandidates(platform, env, home) {
  if (platform === "win32") {
    const folders = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].filter(Boolean);
    return ["Google\\Chrome\\Application\\chrome.exe", "Microsoft\\Edge\\Application\\msedge.exe"]
      .flatMap((program) => folders.map((folder) => path.win32.join(folder, program)));
  }
  if (platform === "darwin") {
    return ["Google Chrome", "Microsoft Edge"].flatMap((name) => ["/Applications", `${home}/Applications`]
      .map((folder) => `${folder}/${name}.app/Contents/MacOS/${name}`));
  }
  const folders = (env.PATH || "").split(":").filter(Boolean);
  return ["google-chrome", "microsoft-edge", "chromium", "chromium-browser"]
    .flatMap((name) => folders.map((folder) => path.posix.join(folder, name)));
}

export function findBrowser({ platform = process.platform, env = process.env, home = homedir(), exists = existsSync } = {}) {
  if (env.RESONANCE_BROWSER) return exists(env.RESONANCE_BROWSER) ? env.RESONANCE_BROWSER : null;
  return browserCandidates(platform, env, home).find((candidate) => exists(candidate)) || null;
}

// "ours" is this copy of Unstruck, "other" is anything else that answers, "none" means nothing does.
function whoIsOn(port, copyId) {
  return new Promise((resolve) => {
    const request = get({ host: "127.0.0.1", port, path: "/", timeout: 1000, agent: false }, (response) => {
      response.destroy();
      resolve(response.headers["x-resonance"] === copyId ? "ours" : "other");
    });
    request.on("timeout", () => { request.destroy(); resolve("other"); });
    request.on("error", (error) => resolve(error.code === "ECONNREFUSED" ? "none" : "other"));
  });
}

function startInBackground(port) {
  const server = fileURLToPath(new URL("./server.mjs", import.meta.url));
  spawn(process.execPath, [server], { detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, PORT: String(port) } }).unref();
}

async function waitUntilOurs(port, copyId) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await whoIsOn(port, copyId) === "ours") return true;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return false;
}

// Returns the port to open, and whether this process now owns the server.
async function ensureServer(background) {
  const { copyId, startServer } = await import("./server.mjs");
  const states = await Promise.all(ports.map((port) => whoIsOn(port, copyId)));
  const running = states.indexOf("ours");
  if (running >= 0) return { port: ports[running], owned: false };
  let failure = new LaunchError(exitCodes.noPort, "Ports 4174 to 4179 are all in use by other programs. Close one of them, or restart the computer, then try again.");
  for (const port of ports.filter((_, index) => states[index] === "none")) {
    if (background) {
      startInBackground(port);
      if (await waitUntilOurs(port, copyId)) return { port, owned: false };
      failure = new LaunchError(exitCodes.serverFailed, "The Unstruck server did not start. Copy the whole Unstruck folder again, then retry.");
      continue;
    }
    try {
      await startServer(port);
      return { port, owned: true };
    } catch (error) {
      if (error.code !== "EADDRINUSE" && error.code !== "EACCES") throw new LaunchError(exitCodes.serverFailed, `The Unstruck server did not start: ${error.message}`);
    }
  }
  throw failure;
}

// On a Mac, a browser started directly by another program may not be allowed to write its own profile, and quits at once.
// `open` starts it the way a double-click does. waits: the command ends by itself and its exit code says whether it worked.
export function browserCommand(platform, browser, url) {
  const options = [`--app=${url}`, "--start-fullscreen"];
  const bundle = platform === "darwin" && /^(.+\.app)\/Contents\/MacOS\/[^/]+$/.exec(browser)?.[1];
  if (bundle) return { command: "/usr/bin/open", args: ["-na", bundle, "--args", ...options], waits: true };
  return { command: browser, args: options, waits: false };
}

function openBrowser(browser, url) {
  const { command, args, waits } = browserCommand(process.platform, browser, url);
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    const fail = (reason) => reject(new LaunchError(exitCodes.browserFailed, `The browser could not be opened: ${reason}\nOpen ${url} in Chrome or Edge yourself.`));
    child.once("error", (error) => fail(error.message));
    if (waits) child.once("exit", (code) => code === 0 ? resolve() : fail(`macOS reported error ${code}`));
    else child.once("spawn", () => { child.unref(); resolve(); });
  });
}

async function main() {
  const background = process.argv.includes("--background");
  if (Number(process.versions.node.split(".")[0]) < 18) {
    throw new LaunchError(exitCodes.oldNode, `Unstruck needs Node.js 18 or newer, and this computer has ${process.versions.node}. Install the current version from https://nodejs.org, then try again.`);
  }
  const browser = findBrowser();
  if (!browser) {
    throw new LaunchError(exitCodes.noBrowser, process.env.RESONANCE_BROWSER
      ? `RESONANCE_BROWSER points to a file that does not exist: ${process.env.RESONANCE_BROWSER}`
      : "Unstruck needs Google Chrome or Microsoft Edge. Install one of them, then try again.");
  }
  const { port, owned } = await ensureServer(background);
  const url = `http://127.0.0.1:${port}/`;
  try {
    await openBrowser(browser, url);
  } catch (error) {
    if (!owned) throw error;
    console.error(`\n${error.message}\n`);
  }
  if (owned) console.log(`Unstruck is running at ${url}\nKeep this window open while you play. Close it to stop Unstruck.`);
  else if (!background) console.log(`Unstruck was already running at ${url}, so a new window was opened there.`);
}

function runDirectly() {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
}

if (runDirectly()) {
  main().catch((error) => {
    console.error(`\nUnstruck could not start.\n${error.message}\n`);
    process.exit(error.code in Object.fromEntries(Object.values(exitCodes).map((code) => [code, true])) ? error.code : 1);
  });
}
