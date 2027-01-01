// The first start: camera, light, sound, then "Fit my hands". Every step turns green when it is fine, and says what to do when it is not.
// It shows once, before the first instrument opens. Later it is under More, Advanced.
import { loadInstrumentSamples, playNote, startAudio } from "./audio.js";
import { calibrationPanel, launchScreen } from "./dom.js";
import { closeCalibration, collectCalibrationFrame, onFitClosed, openCalibration } from "./calibration.js";
import { cameraProblem, openCamera, otherCamera } from "./devices.js";
import { health, readLight } from "./diagnostics.js";
import { pressByHand, stopPressing } from "./hand-press.js";
import { lightSays, pictureIsBlack } from "./problems.js";
import { readPreference, savePreference } from "./preferences.js";
import { state } from "./state.js";
import { loadHandTracker, readHands } from "./tracking.js";
import { restHands } from "./play.js";

const key = "unstruck-setup-done";
const find = (id) => document.querySelector(`#setup-${id}`);
const [screen, picture, handCanvas, slot, title, back, skip] = ["screen", "camera", "hands", "slot", "title", "back", "skip"].map(find);
const pen = handCanvas.getContext("2d");
const steps = Object.fromEntries([...screen.querySelectorAll("[data-step]")].map((step) => [step.dataset.step, step]));
const panelHome = calibrationPanel.parentElement;
let run = null;

export const setupDone = () => readPreference(key) === "1";
export const inSetup = () => run !== null;

// how: "wait" (not yet), "now", "good", "bad" (needs the player) or "fair" (works, could be better).
function say(name, how, text, buttons = []) {
  const step = steps[name];
  const signature = `${how}|${text}|${buttons.map(([label]) => label)}`;
  if (step.dataset.said === signature) return;
  Object.assign(step.dataset, { how, said: signature });
  step.querySelector("p").textContent = text;
  step.querySelector(".setup-buttons").replaceChildren(...buttons.map(([label, action], index) => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: label, className: index ? "ghost-button" : "primary-button" });
    button.addEventListener("click", action);
    return button;
  }));
}
const waitFor = (name, how, text, choices) => new Promise((resolve) => say(name, how, text, choices.map(([label, value]) => [label, () => resolve(value)])));
const pause = (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds));

async function checkCamera(mine) {
  while (run === mine) {
    say("camera", "now", "Choose Allow when the computer asks.");
    try {
      if (!state.cameraStream?.active) await openCamera();
      if (run !== mine) return;
      picture.srcObject = state.cameraStream;
      await picture.play();
      // A camera needs a moment to get used to the light.
      for (let tries = 0; tries < 12 && run === mine; tries += 1) {
        health.light = readLight(picture);
        if (!pictureIsBlack(health.light)) { say("camera", "good", "The camera sees you."); return; }
        await pause(250);
      }
      if (run !== mine) return;
      const next = await otherCamera();
      const choice = await waitFor("camera", "bad", "The picture is black. Open the camera’s cover, or close the other app that uses it.", [["Try again", "again"], ...(next ? [["Use another camera", "other"]] : [])]);
      if (choice === "other") await next();
    } catch (error) {
      if (run !== mine) return;
      console.warn("The camera check failed", error);
      await waitFor("camera", "bad", cameraProblem(error), [["Try again", "again"]]);
    }
  }
}

async function checkLight(mine) {
  let good = 0;
  let onward = false;
  while (run === mine && !onward) {
    health.light = readLight(picture);
    const { how, text } = lightSays(health.light);
    good = how === "good" ? good + 1 : 0;
    if (good >= 3) break;
    // Dim light works, so nobody is held up by it.
    say("light", how === "good" ? "now" : how, how === "good" ? "Looking at your light." : text, how === "good" ? [] : [["Go on anyway", () => { onward = true; }]]);
    await pause(300);
  }
  if (run === mine) say("light", onward ? "fair" : "good", onward ? "It works. More light in front of you helps fast fingers." : "Your light is good.");
}

function playTestSound() {
  const at = state.audioContext.currentTime + 0.05;
  [261.63, 329.63, 392, 523.25].forEach((note, index) => playNote(note, "piano", true, 0.85, null, at + index * 0.16, { quiet: true, sound: "grand", duration: 1.6 }));
}

async function checkSound(mine) {
  if (!state.audioContext) await startAudio();
  if (state.audioContext.state !== "running") state.audioContext.resume().catch(() => {});
  loadInstrumentSamples();
  let text = "Four notes are playing. Do you hear them?";
  while (run === mine) {
    playTestSound();
    const heard = await waitFor("sound", "now", text, [["Yes, I hear it", true], ["No", false]]);
    if (run !== mine) return;
    if (heard) { say("sound", "good", "Your sound works."); return; }
    text = "Turn the computer’s volume up and check which speaker or headphones it uses. Do you hear it now?";
  }
}

async function checkHands(mine) {
  if (!state.landmarker) say("hands", "now", "Loading hand tracking.");
  while (run === mine) {
    try { await loadHandTracker(); break; } catch (error) {
      if (run !== mine) return;
      console.error("Hand tracking failed to load", error);
      await waitFor("hands", "bad", "Hand tracking could not load. Check your internet connection the first time, then try again.", [["Try again", true]]);
    }
  }
  if (run !== mine) return;
  say("hands", "now", "Unstruck learns how your fingers tap.");
  slot.append(calibrationPanel);
  screen.classList.add("is-fitting");
  const fitted = await new Promise((resolve) => { onFitClosed(resolve); openCalibration(); });
  if (run !== mine) return;
  screen.classList.remove("is-fitting");
  say("hands", fitted ? "good" : "fair", fitted ? "Unstruck knows your hands." : "The usual hand settings are used.");
}

// The player's fingertips on the picture, so it is clear that the hands are seen.
function drawTips(hands) {
  const { clientWidth, clientHeight } = handCanvas;
  if (handCanvas.width !== clientWidth || handCanvas.height !== clientHeight) Object.assign(handCanvas, { width: clientWidth, height: clientHeight });
  pen.clearRect(0, 0, clientWidth, clientHeight);
  const ratio = picture.videoWidth / picture.videoHeight || 16 / 9;
  // The picture fills its frame, so its edges may be cut off.
  const wide = Math.max(clientWidth, clientHeight * ratio);
  const tall = wide / ratio;
  pen.strokeStyle = "#fff";
  pen.lineWidth = 2.5;
  for (const { landmarks } of hands) {
    for (const tip of [4, 8, 12, 16, 20]) {
      pen.beginPath();
      pen.arc((clientWidth - wide) / 2 + (1 - landmarks[tip].x) * wide, (clientHeight - tall) / 2 + landmarks[tip].y * tall, 9, 0, Math.PI * 2);
      pen.stroke();
    }
  }
}

// The hand moves the ring over the whole window. The outer part of the camera picture is left out, because a hand there is half outside it.
const reach = (share) => (share - 0.14) / 0.72;
function readPicture(result, at) {
  const hands = readHands(result, at, 33);
  state.trackedHands = hands;
  drawTips(hands);
  collectCalibrationFrame(result.landmarks || [], hands, at);
  // While the fingers are being measured, a resting hand must not press anything.
  if (state.calibrationRun) stopPressing();
  else pressByHand([...screen.querySelectorAll("button")], hands.map(({ landmarks }) => ({ x: reach(1 - landmarks[8].x) * window.innerWidth, y: reach(landmarks[8].y) * window.innerHeight })), at);
}

function watch(mine) {
  let last = -1;
  const next = (now) => {
    if (run !== mine) return;
    requestAnimationFrame(next);
    // Behind an open instrument the main loop already sends the pictures.
    if (state.stageStarted && !state.atHome) return;
    if (!state.landmarker || picture.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || picture.currentTime === last) return;
    if (state.landmarker.offer(picture, now, false)) last = picture.currentTime;
  };
  requestAnimationFrame(next);
}

function finish(answer) {
  const { resolve } = run;
  run = null;
  if (calibrationPanel.classList.contains("is-open")) closeCalibration();
  onFitClosed(null);
  panelHome.append(calibrationPanel);
  screen.classList.remove("is-fitting");
  state.handListener = null;
  state.trackedHands = [];
  stopPressing();
  picture.srcObject = null;
  screen.hidden = true;
  launchScreen.inert = false;
  if (answer) savePreference(key, "1");
  resolve(answer);
}

// Resolves to true when the player goes on to play, and to false after Back.
export function runSetup() {
  if (run) return Promise.resolve(false);
  return new Promise((resolve) => {
    const mine = { resolve };
    run = mine;
    const again = state.stageStarted && !state.atHome;
    title.textContent = again ? "Check your setup" : "Let’s get you ready";
    skip.textContent = again ? "Back to playing" : "Skip and play";
    back.hidden = again;
    restHands();
    for (const name of Object.keys(steps)) say(name, "wait", "");
    screen.hidden = false;
    launchScreen.inert = true;
    screen.focus({ preventScroll: true });
    state.handListener = readPicture;
    watch(mine);
    loadHandTracker().catch(() => {});
    (async () => {
      for (const check of [checkCamera, checkLight, checkSound, checkHands]) {
        await check(mine);
        if (run !== mine) return;
      }
      title.textContent = "You are ready";
      await pause(1100);
      if (run === mine) finish(true);
    })().catch((error) => { console.error("The setup check stopped", error); if (run === mine) finish(true); });
  });
}

back.addEventListener("click", () => { if (run) finish(false); });
skip.addEventListener("click", () => { if (run) finish(true); });
screen.addEventListener("keydown", (event) => {
  // The keys of the instruments do nothing here.
  event.stopPropagation();
  if (event.key === "Escape") (back.hidden ? skip : back).click();
});
