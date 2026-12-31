// Brings recordings, stars, the set list and setups from the old browser copy of Unstruck into this app, once.
// Browsers keep that work under the address it was made at (127.0.0.1, ports 4174 to 4179), and only a page at the same address
// may read it. So this opens such a page in Chrome or Edge for a moment. Nothing leaves the computer and nothing is deleted in the browser.
const { execFile } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { createWriteStream } = require("node:fs");
const { mkdtemp, readFile, rm } = require("node:fs/promises");
const { createServer } = require("node:http");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");

const ports = [4174, 4175, 4176, 4177, 4178, 4179];

// Runs in the browser, at the old address.
async function sendEverything(next) {
  const say = (text) => { document.querySelector("p").textContent = text; };
  const send = async (kind, body) => { if (!(await fetch(`${location.pathname}/${kind}`, { method: "POST", body })).ok) throw new Error("Unstruck did not take the file"); };
  try {
    await send("settings", JSON.stringify({ ...localStorage }));
    const database = await new Promise((resolve) => {
      const request = indexedDB.open("unstruck-recordings", 1);
      // No recordings were ever made here, so leave no empty database behind.
      request.onupgradeneeded = () => request.transaction.abort();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    });
    if (database) {
      const read = (store, action) => new Promise((resolve, reject) => {
        const request = action(database.transaction(store).objectStore(store));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const list = await read("list", (store) => store.getAll());
      for (const [index, entry] of list.entries()) {
        say(`Moving recording ${index + 1} of ${list.length}`);
        const file = await read("files", (store) => store.get(entry.id));
        if (!file) continue;
        await send("file", file);
        await send("entry", JSON.stringify({ entry, type: file.type }));
      }
    }
    if (next) location.replace(next);
    else { await send("done", ""); say("Done. You can close this page and go back to Unstruck."); }
  } catch (error) { say(`This did not work: ${error.message}. Close this page and try again in Unstruck.`); }
}

const page = (next) => `<!doctype html><meta charset="utf-8"><title>Unstruck</title>
<style>body{margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#09090a;color:#fff;font:18px/1.5 -apple-system,"Segoe UI",sans-serif}</style>
<h1>Moving your work into the Unstruck app</h1><p>One moment</p><script>(${sendEverything})(${JSON.stringify(next)})</script>`;

// Resolves with what the browser had: { settings: [...], recordings: [{ entry, type, file }], busy: [ports], folder }.
async function collect(openPage, minutes = 10) {
  const folder = await mkdtemp(path.join(tmpdir(), "unstruck-move-"));
  const secret = `/${randomBytes(24).toString("hex")}`;
  const found = { settings: [], recordings: [], busy: [], folder };
  const servers = [];
  let finish;
  const finished = new Promise((resolve) => { finish = resolve; });
  let last = null;
  let address = [];
  const text = async (request) => { const parts = []; for await (const part of request) parts.push(part); return Buffer.concat(parts).toString("utf8"); };
  const answer = async (request, response) => {
    const port = request.socket.localPort;
    const own = `127.0.0.1:${port}`;
    // Only the page opened from here knows the secret, and another website cannot pretend to be this address.
    if (request.headers.host !== own || !request.url.startsWith(secret)) { response.writeHead(404).end(); return; }
    const kind = request.url.slice(secret.length);
    if (request.method === "GET" && !kind) {
      const next = address[address.indexOf(port) + 1];
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }).end(page(next ? `http://127.0.0.1:${next}${secret}` : ""));
      return;
    }
    if (request.method !== "POST" || request.headers.origin !== `http://${own}`) { response.writeHead(403).end(); return; }
    if (kind === "/settings") found.settings.push(JSON.parse(await text(request)));
    else if (kind === "/file") {
      last = path.join(folder, randomBytes(8).toString("hex"));
      await pipeline(request, createWriteStream(last));
    } else if (kind === "/entry") found.recordings.push({ ...JSON.parse(await text(request)), file: last });
    else if (kind === "/done") finish(true);
    response.writeHead(204).end();
  };
  try {
    for (const port of ports) {
      const server = createServer((request, response) => answer(request, response).catch(() => response.writeHead(500).end()));
      const free = await new Promise((resolve) => { server.once("error", () => resolve(false)); server.listen(port, "127.0.0.1", () => resolve(true)); });
      if (free) servers.push(server); else found.busy.push(port);
    }
    address = ports.filter((port) => !found.busy.includes(port));
    if (!address.length) return { ...found, complete: false };
    const timer = setTimeout(() => finish(false), minutes * 60000);
    await openPage(`http://127.0.0.1:${address[0]}${secret}`);
    const complete = await finished;
    clearTimeout(timer);
    return { ...found, complete };
  } finally {
    // Give the page a moment to get its last answer.
    setTimeout(() => servers.forEach((server) => { server.close(); server.closeAllConnections(); }), 1500);
  }
}

// The old launcher used Chrome first, then Edge, so the work is in one of those and not always in the default browser.
function openInOldBrowser(url, openDefault) {
  if (process.platform !== "darwin") return openDefault(url);
  const tryNext = ([name, ...others]) => new Promise((resolve, reject) => {
    execFile("/usr/bin/open", ["-a", name, url], (error) => { if (!error) resolve(); else if (others.length) resolve(tryNext(others)); else reject(error); });
  });
  return tryNext(["Google Chrome", "Microsoft Edge"]);
}

// Runs in the app's own page. What is already here always stays.
async function takeIn({ settings, recordings }) {
  const store = await import("/src/recordings-store.js");
  const { mergeStars, mergeSongs } = await import("/src/account/merge.js");
  const { mergeImportedPresets, parsePresets } = await import("/src/setup-format.js");
  const parse = (text, fallback) => { try { return JSON.parse(text) ?? fallback; } catch { return fallback; } };
  const here = (key) => localStorage.getItem(key);
  // Camera and MIDI names are different for every address, and a login belongs to the place it was made.
  const never = new Set(["resonance-camera", "resonance-midi-output", "unstruck-session", "unstruck-saved-for", "unstruck-launch-mode"]);
  for (const old of settings) for (const [key, value] of Object.entries(old)) {
    if (!/^(unstruck|resonance)-/.test(key) || never.has(key)) continue;
    if (key === "unstruck-progress") localStorage.setItem(key, JSON.stringify(mergeStars(parse(here(key), {}), parse(value, {}))));
    else if (key === "unstruck-setlist") localStorage.setItem(key, JSON.stringify(mergeSongs(parse(here(key), []), parse(value, []), true)));
    else if (key === "resonance-performance-presets") localStorage.setItem(key, JSON.stringify(mergeImportedPresets(parsePresets(here(key)), value).presets));
    else if (here(key) === null) localStorage.setItem(key, value);
  }
  const known = new Set((await store.listRecordings()).map((entry) => entry.id));
  let moved = 0;
  for (const [index, { entry, type }] of recordings.entries()) {
    if (known.has(entry.id)) continue;
    const file = await (await fetch(`/moved/${index}`)).blob();
    await store.saveRecording(entry, new Blob([file], { type }));
    known.add(entry.id);
    moved += 1;
  }
  return moved;
}

let current = null;
const movedFile = async (index) => (current?.recordings[index] ? readFile(current.recordings[index].file) : null);

async function moveIn(contents, openDefault) {
  current = await collect((url) => openInOldBrowser(url, openDefault));
  try {
    const { complete, busy, recordings, settings } = current;
    const list = { settings, recordings: recordings.map(({ entry, type }) => ({ entry, type })) };
    const moved = await contents.executeJavaScript(`(${takeIn})(${JSON.stringify(list).replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029")})`);
    return { complete, busy, moved };
  } finally {
    await rm(current.folder, { recursive: true, force: true });
    current = null;
  }
}

module.exports = { collect, moveIn, movedFile };
