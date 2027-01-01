// The downloadable Unstruck app for macOS, Windows and Linux. It shows the same files as the website in its own window,
// so nobody has to install Node.js or a browser. Everything stays on the computer.
const { app, BrowserWindow, Menu, dialog, net, powerSaveBlocker, protocol, session, shell, systemPreferences } = require("electron");
const { existsSync } = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { moveIn, movedFile } = require("./move.cjs");

// Browser storage (setups, stars, recordings) belongs to this address. Changing it would make people's saved work disappear.
const origin = "app://unstruck";
const files = app.isPackaged ? path.join(process.resourcesPath, "unstruck") : path.join(__dirname, "..");
const types = {
  ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".mp3": "audio/mpeg",
  ".png": "image/png", ".svg": "image/svg+xml", ".task": "application/octet-stream", ".wasm": "application/wasm",
  ".webp": "image/webp", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2",
};
const allowed = new Set(["media", "midi", "midiSysex", "fullscreen", "persistent-storage"]);
let main = null;

// Chromium would otherwise fetch its own extras, such as spelling lists, from Google. Unstruck needs none of them.
app.commandLine.appendSwitch("disable-component-update");
app.commandLine.appendSwitch("disable-background-networking");

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

async function serve(request) {
  const url = new URL(request.url);
  let name;
  try { name = decodeURIComponent(url.pathname); } catch { return new Response("Bad request", { status: 400 }); }
  const moved = /^\/moved\/(\d+)$/.exec(name);
  if (moved && url.host === "unstruck") {
    const content = await movedFile(Number(moved[1]));
    return content ? new Response(content) : new Response("Not found", { status: 404 });
  }
  const file = path.resolve(files, `.${name === "/" ? "/index.html" : name}`);
  if (url.host !== "unstruck" || !file.startsWith(files + path.sep)) return new Response("Not found", { status: 404 });
  try {
    const found = await net.fetch(pathToFileURL(file).toString());
    return new Response(found.body, { headers: { "Content-Type": types[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" } });
  } catch { return new Response("Not found", { status: 404 }); }
}

// macOS asks once. After a "no", only System Settings can change it, so say where.
async function askMac() {
  if (process.platform !== "darwin") return;
  await systemPreferences.askForMediaAccess("microphone").catch(() => false);
  if (await systemPreferences.askForMediaAccess("camera").catch(() => false)) return;
  const { response } = await dialog.showMessageBox(main, {
    type: "info", message: "Unstruck needs your camera", buttons: ["Open Settings", "Later"], defaultId: 0, cancelId: 1,
    detail: "Turn on Unstruck under Privacy & Security, Camera. Then open Unstruck again.",
  });
  if (response === 0) shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_Camera");
}

let moving = false;
async function moveFromBrowser() {
  if (moving || !main) return;
  moving = true;
  try {
    const { response } = await dialog.showMessageBox(main, {
      type: "info", message: "Bring your work over from the browser?", buttons: ["Bring it over", "Cancel"], defaultId: 0, cancelId: 1,
      detail: "Your recordings, stars, set list and setups from the old browser copy are copied into this app. A page opens in Chrome or Edge for a moment. The originals stay in the browser.",
    });
    if (response !== 0) return;
    const { complete, busy, moved } = await moveIn(main.webContents, (url) => shell.openExternal(url));
    const notes = [];
    if (!complete) notes.push("The browser page did not finish, so something may be missing. You can do this again: nothing is copied twice.");
    if (busy.length) notes.push(`An old Unstruck is still running (${busy.join(", ")}), so its work could not be read. Restart the computer and do this again.`);
    app.focus({ steal: true });
    await dialog.showMessageBox(main, { type: notes.length ? "warning" : "info", message: `${moved} ${moved === 1 ? "recording" : "recordings"} moved`, detail: notes.join("\n\n") || "Your stars, set list and setups are here too." });
    main?.webContents.reload();
  } catch (error) {
    await dialog.showMessageBox(main, { type: "error", message: "Your work could not be brought over", detail: `${error.message}\n\nNothing was changed in the browser.` });
  } finally { moving = false; }
}

function openWindow() {
  main = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 640, show: false, backgroundColor: "#09090a", title: "Unstruck",
    icon: process.platform === "linux" ? path.join(files, "docs/images/unstruck-icon.png") : undefined,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  });
  main.once("ready-to-show", () => { main.maximize(); main.show(); });
  main.on("closed", () => { main = null; app.quit(); });
  main.webContents.setWindowOpenHandler(({ url }) => {
    // The audience screen is an empty window that the page draws into.
    if (url === "" || url === "about:blank") return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#000000", minWidth: 320, minHeight: 180 } };
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  main.webContents.on("will-navigate", (event, url) => { if (!url.startsWith(`${origin}/`)) event.preventDefault(); });
  main.webContents.on("before-input-event", (event, input) => {
    if (process.platform === "darwin" || input.type !== "keyDown" || input.key !== "F11") return;
    event.preventDefault();
    main.setFullScreen(!main.isFullScreen());
  });
  main.loadURL(`${origin}/`);
}

// `Unstruck --self-test` opens the app, checks that the start screen is really there, and closes. The release build runs it on every system.
async function selfTest() {
  setTimeout(() => app.exit(1), 60000);
  await new Promise((resolve) => main.webContents.once("did-finish-load", resolve));
  await new Promise((resolve) => setTimeout(resolve, 6000));
  // "Play now" is in the page itself. The song list is made by the app's code, so it only appears when that runs.
  const result = await main.webContents.executeJavaScript(`(async () => {
    const press = (mode) => document.querySelector('[data-launch-mode="' + mode + '"]').click();
    const play = document.getElementById("launch-play-button")?.offsetWidth > 0;
    press("learn");
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const songs = [...document.querySelectorAll("#launch-songs button")].filter((button) => button.offsetWidth > 0).length;
    press("stage");
    return { title: document.title, secure: isSecureContext, camera: Boolean(navigator.mediaDevices), play, songs };
  })()`);
  console.log(`self-test ${JSON.stringify(result)}`);
  app.exit(result.title === "Unstruck" && result.secure && result.camera && result.play && result.songs > 0 ? 0 : 1);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (main?.isMinimized()) main.restore(); main?.focus(); });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {
    if (!existsSync(path.join(files, "index.html"))) {
      dialog.showErrorBox("Unstruck could not open", "Some of its files are missing. Download Unstruck again and reinstall it.");
      app.quit();
      return;
    }
    session.defaultSession.setSpellCheckerEnabled(false);
    protocol.handle("app", serve);
    const ours = (address) => String(address || "").startsWith(origin);
    session.defaultSession.setPermissionRequestHandler((page, permission, answer, details) => answer(allowed.has(permission) && ours(details.requestingUrl)));
    session.defaultSession.setPermissionCheckHandler((page, permission, address) => allowed.has(permission) && ours(address));
    Menu.setApplicationMenu(process.platform === "darwin"
      ? Menu.buildFromTemplate([{ role: "appMenu" }, { label: "File", submenu: [{ label: "Bring Work Over from Browser…", click: moveFromBrowser }, { role: "close" }] }, { role: "editMenu" }, { label: "View", submenu: [{ role: "togglefullscreen" }] }, { role: "windowMenu" }])
      : null);
    // Hands in the air do not count as using the computer, so without this the screen would go dark in the middle of a song.
    powerSaveBlocker.start("prevent-display-sleep");
    openWindow();
    if (process.argv.includes("--self-test")) selfTest().catch(() => app.exit(1));
    else {
      askMac();
      if (process.argv.includes("--bring-over")) main.webContents.once("did-finish-load", moveFromBrowser);
    }
  });
}
