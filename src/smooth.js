// Smooth mode: hands and sound come first. When pictures arrive late, the drawing gets simpler within a second or two,
// and the computer's level is remembered for a day, so the next start is smooth from the first note.
import { slowBand } from "./band/band.js";
import { createPacer, highest, rememberedLevel } from "./pace.js";
import { readPreference, savePreference } from "./preferences.js";
import { state } from "./state.js";

const key = "unstruck-smooth";
const button = document.querySelector("#smooth-button");

const pacer = createPacer();
let onChange = () => {};
let tracked = false;
let waitingSince = 0;
export let smoothLevel = rememberedLevel(readPreference(key), Date.now());

export function applySmooth() {
  document.body.classList.toggle("is-saving-power", smoothLevel > 0);
  state.instrumentHologram?.setDetail(smoothLevel);
  slowBand(smoothLevel);
  button?.setAttribute("aria-checked", String(smoothLevel > 0));
}

function setLevel(level) {
  smoothLevel = level;
  savePreference(key, JSON.stringify({ level, at: Date.now() }));
  pacer.rest(performance.now(), 1500);
  applySmooth();
  onChange();
}

export const restPacer = (time = 1500) => pacer.rest(performance.now(), time);

export function keepPace(now, trackingTime) {
  if (document.hidden || smoothLevel >= highest) return;
  // While hand tracking is still loading, late pictures say little about the computer. But on a busy one they are the reason
  // that it never finishes, so after a few seconds the drawing makes room for it.
  if (!state.landmarker) {
    tracked = false;
    waitingSince ||= now;
    if (now - waitingSince > 6000 && pacer.picture(now, 0)) setLevel(smoothLevel + 1);
    return;
  }
  if (!tracked) { tracked = true; restPacer(3000); }
  if (pacer.picture(now, trackingTime)) setLevel(smoothLevel + 1);
}

export function connectSmooth(changed) {
  onChange = changed;
  button?.addEventListener("click", () => setLevel(smoothLevel ? 0 : 2));
  applySmooth();
}
