// The playing screen: only the instrument, the player's hands and a small camera picture.
// The buttons leave while somebody plays and come back when the mouse moves. By hand, the small ring in the corner opens a menu.
import { calibrationPanel, guidePanel, instrumentExitButton, rack, recordButton, stagePanel, toneControls, voiceButtons } from "./dom.js";
import { pressByHand, stopPressing } from "./hand-press.js";
import { readPreference, savePreference } from "./preferences.js";
import { restHands } from "./play.js";
import { state } from "./state.js";
import { hideHint, showHint } from "./ui.js";

const [dot, menu, row, actions, result, bigButton] = ["#hand-dot", "#hand-menu", "#hand-instruments", "#hand-actions", "#learn-result", "#big-camera-button"].map((id) => document.querySelector(id));
const leaveAfter = 2600;
const knownKey = "unstruck-hand-menu-known";
let movedAt = -Infinity;
let mouse = null;
let quiet = false;
let told = false;
let handsAt = -Infinity;
let commands = {};

export const bigCamera = () => document.body.classList.contains("has-big-camera");
// The hands are drawn as light wherever the camera picture is too small to see them in.
export const drawnHands = () => !bigCamera() && !state.academyMode && !state.poweredOff;

function setBigCamera(on) {
  document.body.classList.toggle("has-big-camera", on);
  bigButton.setAttribute("aria-checked", String(on));
  savePreference("unstruck-big-camera", on ? "1" : "");
}

function setQuiet(on) {
  if (quiet === on) return;
  quiet = on;
  document.body.classList.toggle("is-quiet", on);
  if (!on || told || readPreference(knownKey) || state.coach || state.learning) return;
  told = true;
  showHint("Menu: hold a finger on the ring in the corner, or move the mouse.", "⌁", 5000);
}

const panels = [rack, toneControls, stagePanel, calibrationPanel, guidePanel];
const busy = () => !state.stageStarted || state.atHome || state.poweredOff || state.academyMode || state.fitting || state.daily || !menu.hidden || !result.hidden
  || panels.some((panel) => panel.classList.contains("is-open")) || Boolean(document.activeElement?.matches(".app :focus-visible"));

function look() {
  const now = performance.now();
  if (busy()) setQuiet(false);
  // Hands that rest for a moment do not bring the buttons back. Only the mouse does.
  else if (now - movedAt > leaveAfter && (quiet || now - handsAt < 1500)) setQuiet(true);
}

function wake() {
  movedAt = performance.now();
  setQuiet(false);
}

// ---- The menu for hands
const make = (label, action, name = "ghost-button") => {
  const button = Object.assign(document.createElement("button"), { type: "button", className: name, textContent: label });
  button.addEventListener("click", () => { closeMenu(); action(); });
  return button;
};

function openMenu() {
  if (busy()) return;
  savePreference(knownKey, "1");
  restHands();
  hideHint();
  row.hidden = state.learning;
  for (const button of row.querySelectorAll("button")) button.classList.toggle("is-selected", button.dataset.for === state.activeMode);
  actions.replaceChildren(
    make("Keep playing", () => {}, "primary-button"),
    ...(state.learning
      ? [make("Start again", commands.again), make("Listen", commands.listen), make(document.querySelector("#learn-back").textContent.replace(/^\W+/, "All ").replace("All Band", "Change places").replace("All Songs", "All songs"), commands.home)]
      : [make(state.recording ? "Finish recording" : "Record", () => recordButton.click()), make("How to play", commands.how), make("Start screen", commands.home)]),
  );
  menu.hidden = false;
  setQuiet(false);
}
export function closeMenu() { menu.hidden = true; }

function buildRow() {
  for (const child of document.querySelector(".voice-list").children) {
    if (child.matches(".row-name")) { row.append(child.cloneNode(true)); continue; }
    if (!child.matches(".voice-chip")) continue;
    const button = make("", () => child.click(), "voice-chip");
    button.dataset.for = child === instrumentExitButton ? "air-strings" : child.dataset.voice;
    button.replaceChildren(...[...child.children].filter((part) => !part.matches(".extra-only")).map((part) => part.cloneNode(true)));
    row.append(button);
  }
}

// Called with every camera picture. While hands are choosing a button they do not play: state.pointing.
export function readButtons(hands, now) {
  if (hands.length) handsAt = performance.now();
  // During the daily practice the fingers only practice. Its result has buttons again.
  const daily = state.daily && document.querySelector("#daily");
  const targets = daily ? (daily.classList.contains("is-result") ? [...daily.querySelectorAll("button:not([hidden])")] : null) : !menu.hidden ? [...menu.querySelectorAll("button")] : !result.hidden ? [...result.querySelectorAll("button")] : quiet ? [dot] : null;
  state.pointing = !menu.hidden || !result.hidden || Boolean(daily && targets);
  if (!targets) { stopPressing(); return; }
  pressByHand(targets, hands.map(({ index }) => index), now, { cursor: state.pointing, margin: state.pointing ? 8 : 16 });
}

// again, listen, home, how: what the menu's buttons do.
export function connectCleanScreen(doing) {
  commands = doing;
  buildRow();
  setBigCamera(readPreference("unstruck-big-camera") === "1");
  bigButton.addEventListener("click", () => setBigCamera(!bigCamera()));
  dot.addEventListener("click", openMenu);
  // Some systems report a pointer that "moves" on the spot whenever the page changes under it.
  window.addEventListener("pointermove", ({ screenX, screenY }) => {
    if (mouse && Math.hypot(screenX - mouse.x, screenY - mouse.y) < 4) return;
    mouse = { x: screenX, y: screenY };
    wake();
  }, { passive: true });
  window.addEventListener("pointerdown", wake, { passive: true });
  window.addEventListener("keydown", ({ key }) => { if (key === "Tab") wake(); if (key === "Escape") closeMenu(); });
  window.setInterval(look, 300);
}
