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

export const restPacer = (time = 2500) => pacer.rest(performance.now(), time);

export function keepPace(now, trackingTime) {
  if (document.hidden || smoothLevel >= highest) return;
  // While hand tracking is still loading, late pictures say nothing about the computer.
  if (!state.landmarker) { tracked = false; return; }
  if (!tracked) { tracked = true; restPacer(3000); }
  if (pacer.picture(now, trackingTime)) setLevel(smoothLevel + 1);
}

export function connectSmooth(changed) {
  onChange = changed;
  button?.addEventListener("click", () => setLevel(smoothLevel ? 0 : 2));
  applySmooth();
}
