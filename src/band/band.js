// The band on the page: the start screen where a player joins it, and the stage around the player while it plays.
import { showColor } from "../colors.js";
import { launchHow, launchScreen, launchVoice, playfield } from "../dom.js";
import { spell } from "../motion.js";
import { readPreference } from "../preferences.js";
import { state } from "../state.js";
import { members } from "./members.js";
import { bandSong } from "./song.js";

const canvas = document.querySelector("#band-stage");
const home = canvas.parentElement;
const tags = document.querySelector("#band-tags");
const joinButton = document.querySelector("#launch-join-button");
const tagOf = new Map();
let scene = null;
let loading = null;
let shown = "drums";
let visible = false;
let onJoin = () => {};
let jam = { from: null, beat: 0 };

export const inBand = () => document.body.classList.contains("is-band");
export const bandMember = () => shown;
const memberOf = (voice) => members.find((member) => member.voice === voice);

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
  loading ??= import("./scene.js").then(({ createBandScene }) => createBandScene(canvas)).then((made) => {
    scene = made;
    scene.highlight(shown);
    canvas.classList.add("is-ready");
  }).catch((error) => { console.warn("The band needs WebGL", error); });
  return loading;
}

function placeTags() {
  const box = home.getBoundingClientRect();
  for (const [voice, tag] of tagOf) {
    const { feet } = scene.whereIs(voice);
    tag.style.translate = `calc(${(feet.x - box.left).toFixed(1)}px - 50%) ${(feet.y - box.top + 8).toFixed(1)}px`;
  }
}

// On the start screen the band rehearses its song without sound.
function rehearse(now) {
  jam.from ??= now;
  const beat = (now - jam.from) / 60000 * bandSong.tempo;
  for (const [voice, notes] of Object.entries(bandSong.band)) for (const note of notes) if (note.beat >= jam.beat && note.beat < beat + 1) cueNote(voice, note.id, 0.7, jam.from + note.beat / bandSong.tempo * 60000);
  jam.beat = beat + 1;
  if (beat > bandSong.length) jam = { from: now, beat: 0 };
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
  if (!calm.matches) rehearse(now);
  scene.render(now);
  if (!launchScreen.classList.contains("is-joining")) placeTags();
}
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

export function showBandHome(on) {
  if (on === visible) return;
  visible = on;
  if (!on) return;
  showMember(shown);
  load();
  requestAnimationFrame(draw);
}

// A note of a bandmate that sounds at `at`, usually a little ahead, so the hands are there in time.
export function cueNote(voice, id, velocity = 0.8, at = performance.now()) {
  scene?.play(voice, id, velocity, at);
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
// While playing, the hands and the instrument come first: the stage behind them is drawn at most 30 times a second, and 12 on a slow computer.
export function drawBand(now) {
  if (!scene || !inBand()) return;
  if (now - drawnAt < (document.body.classList.contains("is-saving-power") ? 80 : 30)) return;
  drawnAt = now;
  scene.render(now);
}
export const slowBand = () => scene?.lowerResolution();
export const bandCanvas = canvas;

export function connectBand(join) {
  onJoin = join;
  for (const { voice, name } of members) {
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
    for (const { voice } of members) {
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
}
