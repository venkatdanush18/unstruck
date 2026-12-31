// The launch screen: Learn or Stage, a live hologram of the chosen instrument, and either its lessons or a Play button.
import { launchCanvas, launchHow, launchInstrumentButtons, launchVoice } from "./dom.js";
import { showBandHome, showMember, bandMember } from "./band/band.js";
import { enterLists, spell } from "./motion.js";
import { readPreference, savePreference } from "./preferences.js";
import { starsOf } from "./progress.js";
import { pathFor } from "./songs.js";
import { instrumentInstructions, instrumentModes, state, voiceNames } from "./state.js";

const screen = document.querySelector("#launch-screen");
const modeButtons = [...document.querySelectorAll("[data-launch-mode]")];
const [basicList, songList, nextButton, progress] = ["#launch-basics", "#launch-songs", "#launch-next-button", "#launch-progress"].map((id) => document.querySelector(id));

let preview = null;
let running = false;
let shown = "guitar";
const modes = ["band", "learn", "stage"];
let mode = modes.includes(readPreference("unstruck-launch-mode")) ? readPreference("unstruck-launch-mode") : "band";
let openLesson = () => {};
let onRecordings = () => {};
let onModeLeft = () => {};

export const launchPreview = () => preview;

// The instrument that the Play button starts.
export const launchInstrument = () => shown;
export const launchMode = () => mode;

const starText = (count) => (count ? "★".repeat(count) + "☆".repeat(3 - count) : "");

function drawPath() {
  const path = pathFor(shown);
  const fresh = !path.some(({ id }) => starsOf(shown, id));
  const following = fresh ? path.find(({ kind }) => kind === "song") ?? path[0] : path.find(({ id }) => !starsOf(shown, id)) ?? path.find(({ id }) => starsOf(shown, id) < 3) ?? path[0];
  const total = path.reduce((sum, { id }) => sum + starsOf(shown, id), 0);
  progress.textContent = total ? `${total} of ${path.length * 3} stars` : "Tap any finger. The song follows you.";
  nextButton.querySelector("[data-start-label]").textContent = total ? `Go on: ${following.title}` : "Play your first song";
  nextButton.onclick = () => openLesson(shown, following, nextButton);
  for (const [list, kind] of [[basicList, "basic"], [songList, "song"]]) {
    list.replaceChildren(...path.filter((entry) => entry.kind === kind).map((entry, index) => {
      const stars = starsOf(shown, entry.id);
      const button = Object.assign(document.createElement("button"), { type: "button", className: "lesson-row" });
      button.style.setProperty("--at", index);
      button.append(Object.assign(document.createElement("span"), { textContent: entry.title }), Object.assign(document.createElement("small"), { textContent: starText(stars), className: stars ? "has-stars" : "" }));
      button.setAttribute("aria-label", `${entry.title}, ${stars} of 3 stars`);
      button.classList.toggle("is-next", entry === following);
      button.addEventListener("click", () => openLesson(shown, entry, nextButton));
      return button;
    }));
  }
}

export function showLaunchInstrument(voice) {
  shown = voice;
  launchInstrumentButtons.forEach((button) => button.classList.toggle("is-shown", button.dataset.launchInstrument === voice));
  if (mode !== "band") spell(launchVoice, voiceNames[voice][0] + voiceNames[voice].slice(1).toLowerCase());
  if (mode !== "band") launchHow.textContent = instrumentInstructions[voice];
  drawPath();
  preview?.showcase(voice);
}

export function setLaunchMode(next) {
  mode = next;
  if (screen.dataset.mode === "recordings" && mode !== "recordings") onModeLeft();
  if (mode !== "recordings") savePreference("unstruck-launch-mode", mode);
  screen.dataset.mode = mode;
  modeButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.launchMode === mode)));
  if (mode === "recordings") onRecordings();
  showBandHome(mode === "band" && !state.stageStarted || mode === "band" && state.atHome);
  if (mode === "band") showMember(bandMember());
  else if (running) showLaunchInstrument(shown);
  enterLists();
}

export function connectLaunch(onLesson, showRecordings, leaveRecordings) {
  document.addEventListener("saves-loaded", () => { if (running) showLaunchInstrument(shown); });
  openLesson = onLesson;
  onRecordings = showRecordings;
  onModeLeft = leaveRecordings;
  modeButtons.forEach((button) => button.addEventListener("click", () => setLaunchMode(button.dataset.launchMode)));
  for (const button of launchInstrumentButtons) {
    // On stage, looking at an instrument shows it. In Learn that would swap the lessons under the pointer, so there it takes a click.
    for (const event of ["pointerenter", "focus"]) button.addEventListener(event, () => { if (mode === "stage") showLaunchInstrument(button.dataset.launchInstrument); });
  }
  setLaunchMode(mode);
}

export async function startLaunchPreview(voice = shown) {
  running = true;
  showLaunchInstrument(instrumentModes.has(voice) ? voice : "guitar");
  if (preview) return;
  try {
    const { createInstrumentHologram } = await import("../instrument-renderer.js");
    if (!running || preview) return;
    preview = await createInstrumentHologram(launchCanvas);
    preview.showcase(shown);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (now) => {
      if (running && mode !== "band") preview.render(still ? 900 : now);
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  } catch (error) { console.warn("The launch preview needs WebGL", error); }
}

// The preview is kept for the way back. A hidden one is not drawn, so it costs nothing while playing.
export function stopLaunchPreview() { running = false; }
