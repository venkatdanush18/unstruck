// The band on the page: the start screen where a player joins it, and the stage around the player while it plays.
import { showColor } from "../colors.js";
import { launchHow, launchScreen, launchVoice, playfield } from "../dom.js";
import { spell } from "../motion.js";
import { readPreference, savePreference } from "../preferences.js";
import { state } from "../state.js";
import { indianMembers, members } from "./members.js";
import { shows } from "./song.js";

const canvas = document.querySelector("#band-stage");
const home = canvas.parentElement;
const tags = document.querySelector("#band-tags");
const joinButton = document.querySelector("#launch-join-button");
const tagOf = new Map();
let scene = null;
let loading = null;
// Two bands share the stage: each has its members and its song.
const bands = { rock: members, indian: indianMembers };
const everybody = [...members, ...indianMembers];
const kept = "unstruck-band";
let band = readPreference(kept) === "indian" ? "indian" : "rock";
const favorites = { rock: "drums", indian: "tabla" };
let shown = favorites[band];
let visible = false;
let onJoin = () => {};
let jam = { from: null, beat: 0 };

export const inBand = () => document.body.classList.contains("is-band");
export const bandMember = () => shown;
export const songOf = (voice) => shows[indianMembers.some((member) => member.voice === voice) ? "indian" : "rock"];
const memberOf = (voice) => everybody.find((member) => member.voice === voice);

export function showMember(voice) {
  shown = voice;
  const { name, line } = memberOf(voice);
  spell(launchVoice, name);
  launchHow.textContent = line;
  joinButton.querySelector("[data-start-label]").textContent = "Take this place";
  for (const [other, tag] of tagOf) tag.classList.toggle("is-shown", other === voice);
  scene?.highlight(voice);
}

// Without 3D graphics the names still work, so nobody is locked out.
function load() {
  loading ??= import("./scene.js").then(({ createBandScene }) => createBandScene(canvas, band)).then(async (made) => {
    scene = made;
    scene.setDetail(detail);
    await scene.show(band);
    scene.highlight(shown);
    canvas.classList.add("is-ready");
  }).catch((error) => { console.warn("The band needs WebGL", error); });
  return loading;
}

function placeTags() {
  const box = home.getBoundingClientRect();
  for (const [voice, tag] of tagOf) {
    if (tag.hidden) continue;
    const { feet } = scene.whereIs(voice);
    tag.style.translate = `calc(${(feet.x - box.left).toFixed(1)}px - 50%) ${(feet.y - box.top + 8).toFixed(1)}px`;
  }
}

// On the start screen the band rehearses its song without sound.
function rehearse(now) {
  jam.from ??= now;
  const song = shows[band];
  const beat = (now - jam.from) / 60000 * song.tempo;
  for (const [voice, notes] of Object.entries(song.band)) for (const note of notes) if (note.beat >= jam.beat && note.beat < beat + 1) cueNote(voice, note.id, 0.7, jam.from + note.beat / song.tempo * 60000, note.beat);
  jam.beat = beat + 1;
  if (beat > song.length) jam = { from: now, beat: 0 };
}

// The start screen gives up fine edges before it gives up smooth movement.
let pace = { last: 0, slow: 0 };
function keepSmooth(now) {
  const took = now - pace.last;
  pace.last = now;
  if (took > 200) return;
  pace.slow = Math.max(0, pace.slow + (took > 25 ? 1 : -0.5));
  if (pace.slow < 45) return;
  pace.slow = 0;
  scene.lowerResolution();
}

function draw(now) {
  if (!visible) return;
  requestAnimationFrame(draw);
  if (!scene) return;
  keepSmooth(now);
  const ready = scene.shown() === band;
  if (!calm.matches && ready) rehearse(now);
  scene.render(now);
  if (!launchScreen.classList.contains("is-joining") && ready) placeTags();
}
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

const pickers = [...document.querySelectorAll("[data-band]")];
const songName = document.querySelector("#band-song-name");
const songTime = document.querySelector("#band-song-time");
// The names, the song and the chosen player of one band.
function drawBandChoice() {
  const { title, length, tempo } = shows[band];
  const seconds = Math.round(length / tempo * 12) * 5;
  songName.textContent = title;
  songTime.textContent = `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ""}`;
  for (const [voice, tag] of tagOf) tag.hidden = !bands[band].some((member) => member.voice === voice);
  pickers.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.band === band)));
}
export async function chooseBand(name) {
  if (name === band || state.stageStarting || inBand()) return;
  favorites[band] = shown;
  band = name;
  savePreference(kept, name);
  jam = { from: null, beat: 0 };
  drawBandChoice();
  // Names appear when the players they belong to are there.
  tags.classList.add("is-changing");
  showMember(favorites[name]);
  try { await scene?.show(name); } catch (error) { console.warn("This band could not be loaded", error); }
  if (band !== name) return;
  scene?.highlight(shown);
  tags.classList.remove("is-changing");
}

export function showBandHome(on) {
  if (on === visible) return;
  visible = on;
  if (!on) return;
  showMember(shown);
  load();
  requestAnimationFrame(draw);
}

// A note of a bandmate that sounds at `at`, usually a little ahead, so the hands are there in time.
export function cueNote(voice, id, velocity = 0.8, at = performance.now(), beat = null) {
  scene?.play(voice, id, velocity, at, beat);
}

// The flight into a member's place starts right away, while the camera is still being opened.
export async function joinFlight(voice) {
  launchScreen.classList.add("is-joining");
  await scene?.flyTo(voice);
}
export function cancelFlight() {
  launchScreen.classList.remove("is-joining");
  scene?.flyTo(null);
}

// From the start screen to the picture around the player, and back.
export function takePlace(voice) {
  visible = false;
  document.body.classList.add("is-band");
  playfield.prepend(canvas);
  showColor(memberOf(voice).color);
  scene?.setPlaying(true);
}
export function leavePlace() {
  if (!inBand()) return;
  document.body.classList.remove("is-band");
  launchScreen.classList.remove("is-joining");
  home.prepend(canvas);
  showColor(readPreference("unstruck-hologram-color", "ice"));
  scene?.setPlaying(false);
  scene?.flyTo(null);
  jam = { from: null, beat: 0 };
}

let drawnAt = 0;
let detail = 0;
// While playing, the hands and the instrument come first: the stage behind them is drawn at most 30 times a second, and less often in smooth mode.
export function drawBand(now) {
  if (!scene || !inBand()) return;
  if (now - drawnAt < [30, 40, 64, 130][detail]) return;
  drawnAt = now;
  scene.render(now);
}
export function slowBand(level) {
  detail = level;
  scene?.setDetail(level);
}
export const bandCanvas = canvas;

export function connectBand(join) {
  onJoin = join;
  for (const { voice, name } of everybody) {
    const tag = Object.assign(document.createElement("button"), { type: "button", className: "band-tag", textContent: name });
    tag.addEventListener("pointerenter", () => showMember(voice));
    tag.addEventListener("focus", () => showMember(voice));
    tag.addEventListener("click", () => { showMember(voice); onJoin(voice); });
    tags.append(tag);
    tagOf.set(voice, tag);
  }
  // The figures themselves can be pointed at too.
  const under = ({ clientX, clientY }) => {
    if (!scene || state.stageStarting) return null;
    let best = null;
    if (scene.shown() !== band) return null;
    for (const { voice } of bands[band]) {
      const { head, feet } = scene.whereIs(voice);
      const tall = feet.y - head.y;
      const away = Math.abs(clientX - (head.x + feet.x) / 2) / (tall * (voice === "drums" ? 0.45 : 0.3));
      if (away < 1 && clientY > head.y - tall * 0.1 && clientY < feet.y + tall * 0.1 && (!best || away < best.away)) best = { voice, away };
    }
    return best?.voice ?? null;
  };
  canvas.addEventListener("pointermove", (event) => {
    if (inBand()) return;
    const voice = under(event);
    canvas.style.cursor = voice ? "pointer" : "";
    if (voice && voice !== shown) showMember(voice);
  });
  canvas.addEventListener("click", (event) => {
    if (inBand()) return;
    const voice = under(event);
    if (voice) onJoin(voice);
  });
  joinButton.addEventListener("click", () => onJoin(shown));
  pickers.forEach((button) => button.addEventListener("click", () => chooseBand(button.dataset.band)));
  drawBandChoice();
}
