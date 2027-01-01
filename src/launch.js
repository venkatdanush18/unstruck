// The start screen. It opens on "Play now" with the instrument played last. Learn, Band and Recordings are one step away.
import { launchCanvas, launchInstrumentButtons, launchVoice } from "./dom.js";
import { showBandHome, showMember, bandMember } from "./band/band.js";
import { dailyNote } from "./daily.js";
import { enterLists, spell } from "./motion.js";
import { readPreference, savePreference } from "./preferences.js";
import { starsOf } from "./progress.js";
import { pathFor } from "./songs.js";
import { instrumentModes, state, voiceNames } from "./state.js";

const screen = document.querySelector("#launch-screen");
const modeButtons = [...document.querySelectorAll("[data-launch-mode]")];
const [basicList, songList, nextButton, progress] = ["#launch-basics", "#launch-songs", "#launch-next-button", "#launch-progress"].map((id) => document.querySelector(id));

const levelNames = { 1: "Easy", 2: "A little harder", 3: "A challenge" };
const dailyButton = document.querySelector("#daily-button");
const dailyNoteCopy = document.querySelector("#daily-note");

let preview = null;
let running = false;
const lastKey = "unstruck-last-instrument";
const lastInstrument = () => { const voice = readPreference(lastKey); return instrumentModes.has(voice) ? voice : "guitar"; };
export const rememberInstrument = (voice) => savePreference(lastKey, voice);
let shown = lastInstrument();
let mode = "stage";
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
  dailyNoteCopy.textContent = dailyNote();
  for (const [list, kind] of [[basicList, "basic"], [songList, "song"]]) {
    list.replaceChildren(...path.filter((entry) => entry.kind === kind).flatMap((entry, index) => {
      const stars = starsOf(shown, entry.id);
      const button = Object.assign(document.createElement("button"), { type: "button", className: "lesson-row" });
      button.style.setProperty("--at", index);
      button.append(Object.assign(document.createElement("span"), { textContent: entry.title }), Object.assign(document.createElement("small"), { textContent: starText(stars), className: stars ? "has-stars" : "" }));
      button.setAttribute("aria-label", `${entry.title}, ${stars} of 3 stars`);
      button.classList.toggle("is-next", entry === following);
      button.addEventListener("click", () => openLesson(shown, entry, nextButton));
      // Songs are sorted from easy to hard, and the list says where the next level begins.
      const level = entry.level !== path.filter((other) => other.kind === kind)[index - 1]?.level && levelNames[entry.level];
      return level ? [Object.assign(document.createElement("h3"), { textContent: level }), button] : [button];
    }));
  }
}

export function showLaunchInstrument(voice) {
  shown = voice;
  launchInstrumentButtons.forEach((button) => button.classList.toggle("is-shown", button.dataset.launchInstrument === voice));
  if (mode !== "band") spell(launchVoice, voiceNames[voice][0] + voiceNames[voice].slice(1).toLowerCase());
  drawPath();
  preview?.showcase(voice);
}

export function setLaunchMode(next) {
  mode = next;
  if (screen.dataset.mode === "recordings" && mode !== "recordings") onModeLeft();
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
  dailyButton.addEventListener("click", () => onLesson("piano", { daily: true }, dailyButton));
  onRecordings = showRecordings;
  onModeLeft = leaveRecordings;
  modeButtons.forEach((button) => button.addEventListener("click", () => setLaunchMode(button.dataset.launchMode)));
  for (const button of launchInstrumentButtons) {
    // On stage, looking at an instrument shows it. In Learn that would swap the lessons under the pointer, so there it takes a click.
    for (const event of ["pointerenter", "focus"]) button.addEventListener(event, () => { if (mode === "stage") showLaunchInstrument(button.dataset.launchInstrument); });
  }
  // Looking along the row on the way to "Play now" must not change what it opens.
  document.querySelector(".instrument-launch-grid").addEventListener("pointerleave", () => { if (mode === "stage" && running) showLaunchInstrument(lastInstrument()); });
  setLaunchMode(mode);
}

export async function startLaunchPreview(voice = shown) {
  running = true;
  showLaunchInstrument(instrumentModes.has(voice) ? voice : "guitar");
  if (preview) return;
  try {
    const { createInstrumentHologram, warmUp } = await import("../instrument-renderer.js");
    if (!running || preview) return;
    preview = await createInstrumentHologram(launchCanvas);
    warmUp();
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
