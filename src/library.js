// The Recordings page of the start screen: play, rename, download and delete. The hologram plays along with a recording.
import { account, bringHere, dropFromAccount, inAccount, keepRecording, onlyInAccount, renameInAccount } from "./account/account.js";
import { needAccount, serviceReady } from "./account/login.js";
import { launchPreview, setLaunchMode, showLaunchInstrument } from "./launch.js";
import { openClip } from "./clip.js";
import { ordinary } from "./mp4.js";
import { clock, cleanName, fileName, wavBytes } from "./recording-format.js";
import { listRecordings, recordingFile, removeRecording, saveRecording } from "./recordings-store.js";
import { lowestKey } from "./songs.js";
import { instrumentModes } from "./state.js";
import { decode, savesDone } from "./take.js";

const rows = document.querySelector("#recording-rows");
const empty = document.querySelector("#recording-empty");
const problem = document.querySelector("#recording-problem");
const [viewer, film] = [document.querySelector("#film-viewer"), document.querySelector("#film-player")];
const tab = document.querySelector("[data-launch-mode=recordings]");
const sound = new Audio();
let open = null;

const button = (label, text, action, name = "") => {
  const made = Object.assign(document.createElement("button"), { type: "button", textContent: text, className: name });
  made.setAttribute("aria-label", label);
  made.title = label;
  made.addEventListener("click", () => action(made));
  return made;
};

const say = (text) => { problem.textContent = text; };
const trouble = (error) => { console.error("Recordings", error); say("That did not work. The browser may be blocking storage for this page."); };

export function stopRecordingPlayback() {
  sound.pause();
  if (sound.src) { URL.revokeObjectURL(sound.src); sound.removeAttribute("src"); }
  if (open) {
    open.row.classList.remove("is-playing");
    open.play.textContent = "▶";
    open.play.setAttribute("aria-label", `Play ${open.entry.name}`);
    open.draw(0);
  }
  open = null;
}

// A browser recording does not say how long it is until it has been read to the end once. Without that nobody could jump inside it.
export async function loadFilm(player, url) {
  player.src = url;
  await new Promise((resolve, reject) => { player.onloadedmetadata = resolve; player.onerror = () => reject(player.error); });
  if (Number.isFinite(player.duration)) return;
  await new Promise((resolve) => {
    player.ondurationchange = () => { if (Number.isFinite(player.duration)) resolve(); };
    player.currentTime = 1e7;
    window.setTimeout(resolve, 1500);
  });
  player.ondurationchange = null;
  player.currentTime = 0;
}

async function playSound(entry, row, play, draw, from = 0) {
  if (open?.entry.id === entry.id) {
    if (from) { sound.currentTime = from * entry.seconds; return; }
    stopRecordingPlayback();
    return;
  }
  stopRecordingPlayback();
  const file = await recordingFile(entry.id);
  if (!file) throw new Error("The file of this recording is missing");
  const now = { entry, row, play, draw, next: 0 };
  open = now;
  row.classList.add("is-playing");
  play.textContent = "■";
  play.setAttribute("aria-label", `Stop ${entry.name}`);
  if (instrumentModes.has(entry.voice)) showLaunchInstrument(entry.voice);
  sound.volume = 1;
  await loadFilm(sound, URL.createObjectURL(file));
  if (open !== now) return;
  sound.currentTime = from * entry.seconds;
  sound.onended = () => { if (open === now) stopRecordingPlayback(); };
  await sound.play();
  follow(now);
}

// Draws the progress and lets the hologram play the same notes.
function follow(now) {
  if (open !== now) return;
  const at = sound.currentTime;
  now.draw(at / now.entry.seconds);
  sound.volume = Math.max(0, Math.min(1, (now.entry.seconds - at) / 0.12));
  const notes = now.entry.notes ?? [];
  const hologram = launchPreview();
  if (at < now.before) now.next = 0;
  now.before = at;
  while (now.next < notes.length && notes[now.next].at / 1000 <= at) {
    const note = notes[now.next];
    now.next += 1;
    if (at - note.at / 1000 > 0.25 || note.voice !== now.entry.voice || !hologram) continue;
    if (["drums", "dholak", "tabla"].includes(note.voice)) hologram.hitDrum(note.sampleKey, 1);
    else if (note.voice === "piano" || note.voice === "synth" || note.voice === "harmonium") hologram.playKey(Math.round(69 + 12 * Math.log2(note.frequency / 440)) - lowestKey, 1);
    else hologram.pluckString(note.string ?? 0, 1);
  }
  requestAnimationFrame(() => follow(now));
}

async function playFilm(entry) {
  stopRecordingPlayback();
  const file = await recordingFile(entry.id);
  if (!file) throw new Error("The file of this recording is missing");
  viewer.showModal();
  viewer.querySelector("strong").textContent = entry.name;
  await loadFilm(film, URL.createObjectURL(file));
  if (viewer.open) await film.play();
}

function closeFilm() {
  film.pause();
  film.onerror = null;
  if (film.src) URL.revokeObjectURL(film.src);
  film.removeAttribute("src");
  film.load();
}

export function hand(file, name) {
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: name });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

async function download(entry) {
  const file = await recordingFile(entry.id);
  if (!file) throw new Error("The file of this recording is missing");
  if (entry.kind === "video") { hand(await ordinary(file), `${fileName(entry.name)}.${file.type.includes("mp4") ? "mp4" : "webm"}`); return; }
  const decoded = await decode(file);
  hand(new Blob([wavBytes([...Array(decoded.numberOfChannels).keys()].map((side) => decoded.getChannelData(side)), decoded.sampleRate)], { type: "audio/wav" }), `${fileName(entry.name)}.wav`);
}

function drawWave(canvas, peaks) {
  const paint = canvas.getContext("2d");
  const { width, height } = canvas;
  return (share) => {
    paint.clearRect(0, 0, width, height);
    const step = width / (peaks.length || 72);
    for (let index = 0; index < (peaks.length || 72); index += 1) {
      const tall = Math.max(4, (peaks[index] ?? 0) * height);
      paint.fillStyle = index / (peaks.length || 72) < share ? "#fff" : "rgba(255,255,255,.34)";
      paint.beginPath();
      paint.roundRect(index * step + step * 0.2, (height - tall) / 2, step * 0.6, tall, step * 0.3);
      paint.fill();
    }
  };
}

// Runs only once the recording is on this computer.
async function fetchFirst(entry, then) {
  say("Getting it from your account…");
  await bringHere(entry);
  entry.away = false;
  say("");
  return then();
}

// Sound can be kept in the account. That is the one moment where Unstruck asks for a login.
function keepButton(entry) {
  if (entry.kind === "video") return button(`Make a short video of ${entry.name}`, "Short video", () => { stopRecordingPlayback(); openClip(entry).catch(trouble); }, "ghost-button");
  if (!serviceReady) return document.createElement("span");
  if (account.online && inAccount(entry.id)) return Object.assign(document.createElement("span"), { className: "recording-kept", textContent: "In your account" });
  return button(`Save ${entry.name} to your account`, "Save to account", async (made) => {
    made.disabled = true;
    try {
      if (!await needAccount()) return;
      made.textContent = "Saving…";
      await keepRecording(entry);
      await drawRecordings();
    } catch (error) {
      if (error.reason === "full") say("Your account is full. Delete one of its ten recordings first.");
      else if (error.reason === "long") say("This one is too long for the account. About three and a half minutes fit.");
      else if (error.offline) say("Your account can't be reached right now. The recording is safe on this computer.");
      else trouble(error);
    } finally { made.disabled = false; made.textContent = "Save to account"; }
  }, "ghost-button");
}

function rowFor(entry) {
  const row = Object.assign(document.createElement("li"), { className: "recording-row" });
  const video = entry.kind === "video";
  let picture;
  let draw = () => {};
  const play = button(`Play ${entry.name}`, "▶", () => (entry.away ? fetchFirst(entry, () => playSound(entry, row, play, draw)) : video ? playFilm(entry) : playSound(entry, row, play, draw)).catch(trouble), "recording-play");
  if (video) {
    picture = Object.assign(document.createElement("img"), { src: entry.poster, alt: "", className: "recording-poster" });
    picture.addEventListener("click", () => playFilm(entry).catch(trouble));
  } else {
    picture = Object.assign(document.createElement("canvas"), { width: 432, height: 72, className: "recording-wave" });
    draw = drawWave(picture, entry.peaks);
    draw(0);
    picture.addEventListener("click", (event) => (entry.away ? play.click() : playSound(entry, row, play, draw, Math.max(0.001, event.offsetX / picture.clientWidth)).catch(trouble)));
  }
  const name = Object.assign(document.createElement("input"), { type: "text", value: entry.name, maxLength: 60, spellcheck: false });
  name.setAttribute("aria-label", "Name of the recording");
  name.addEventListener("change", () => {
    entry.name = cleanName(name.value, entry.name);
    name.value = entry.name;
    (entry.away ? Promise.resolve() : saveRecording(entry, null)).then(() => renameInAccount(entry)).catch(trouble);
  });
  name.addEventListener("keydown", (event) => { if (event.key === "Enter") name.blur(); });
  const about = Object.assign(document.createElement("small"), { textContent: `${video ? "Video" : "Sound"} · ${clock(entry.seconds)} · ${new Date(entry.at).toLocaleDateString([], { day: "numeric", month: "short" })}` });
  const words = Object.assign(document.createElement("div"), { className: "recording-words" });
  words.append(name, about);
  const save = button(`Download ${entry.name}`, "Download", (made) => {
    made.disabled = true;
    (entry.away ? fetchFirst(entry, () => download(entry)) : download(entry)).catch(trouble).finally(() => { made.disabled = false; });
  }, "ghost-button");
  // Deleting cannot be undone, so it takes a second press.
  const remove = button(`Delete ${entry.name}`, "Delete", async (made) => {
    if (!made.classList.contains("is-sure")) {
      made.classList.add("is-sure");
      made.textContent = "Really delete?";
      window.setTimeout(() => { made.classList.remove("is-sure"); made.textContent = "Delete"; }, 3500);
      return;
    }
    if (open?.entry.id === entry.id) stopRecordingPlayback();
    try {
      // First the account: if it cannot be reached, nothing is deleted and it can be tried again.
      await dropFromAccount(entry.id);
      await removeRecording(entry.id);
      await drawRecordings();
    } catch (error) { trouble(error); }
  }, "ghost-button");
  row.append(play, picture, words, keepButton(entry), save, remove);
  return row;
}

export async function drawRecordings() {
  tab.classList.remove("has-new");
  say("");
  stopRecordingPlayback();
  try {
    await savesDone();
    const list = await listRecordings();
    const away = (await onlyInAccount()).map((entry) => ({ ...entry, away: true }));
    const all = [...list, ...away].sort((a, b) => b.at - a.at);
    rows.replaceChildren(...all.map(rowFor));
    empty.hidden = all.length > 0;
  } catch (error) { trouble(error); }
}

export function openRecordings() {
  setLaunchMode("recordings");
}

export function connectLibrary() {
  let shown = "";
  document.addEventListener("account-changed", () => {
    const now = `${account.online} ${account.cloud.map(({ id }) => id)}`;
    if (now === shown) return;
    shown = now;
    if (document.querySelector("#launch-screen").dataset.mode === "recordings" && !open) drawRecordings();
  });
  document.addEventListener("recording-saved", ({ detail }) => {
    // A film is finished on the way back to the start screen. The dot says where it went.
    if (detail?.kind === "video") tab.classList.add("has-new");
  });
  document.addEventListener("recording-saved", () => { if (document.querySelector("#launch-screen").dataset.mode === "recordings") drawRecordings(); });
  document.querySelector("#film-close").addEventListener("click", () => viewer.close());
  viewer.addEventListener("close", closeFilm);
}
