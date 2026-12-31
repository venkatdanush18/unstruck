// Fits Unstruck to one player's hand: first the pinch, then how far every finger moves in a tap.
import {
  calibrationActions, calibrationCopy, calibrationFinish, calibrationPanel, calibrationProgress,
  calibrationStatus, pinchMeterCopy, pinchMeterNeedle, pinchMeterZone,
} from "./dom.js";
import { createFit, usualFit, useFit } from "./fingers.js";
import { health } from "./diagnostics.js";
import { palmWidth } from "./poses.js";
import { readPreference, savePreference } from "./preferences.js";
import { state } from "./state.js";
import { resizeCanvas } from "./tracking.js";
import { setSensitivity, showHint } from "./ui.js";
import { sentence } from "./words.js";

const fitKey = "unstruck-finger-fit";
try { useFit(JSON.parse(readPreference(fitKey, "null"))); } catch { useFit(null); }
export function resetFit() { savePreference(fitKey, "null"); useFit(null); }
const fingerRow = document.querySelector("#calibration-fingers");
const fingerNames = ["thumb", "index finger", "middle finger", "ring finger", "little finger"];
// A finger that the camera cannot follow must not hold the player up.
const patience = 9000;

// The meter covers 0 to 1.2 palm widths between thumb and index finger.
const meterRange = 1.2;

// The first time somebody plays, Unstruck offers to get to know the hand. Only once, and never in front of the band.
// Nobody has to do it before the first song: "Just tap" works with any hand.
export function offerFit() {
  if (readPreference("unstruck-fit-offered") || !state.landmarker || state.academyMode || state.atHome || state.anyTap) return;
  savePreference("unstruck-fit-offered", "1");
  openCalibration();
}

export function openCalibration() {
  if (!state.landmarker) {
    showHint("HAND TRACKING IS STILL LOADING", "⌁", 1600);
    return;
  }
  if (state.academyMode) {
    showHint("LEAVE THE LESSONS TO CALIBRATE", "⌁", 1600);
    return;
  }
  state.calibrationRun = null;
  calibrationCopy.textContent = "Hold one hand toward the camera. First we learn your pinch, then you tap each finger three times. After that, gentle taps count too.";
  calibrationStatus.textContent = sentence("THREE QUICK STEPS · ABOUT 20 SECONDS");
  calibrationProgress.style.width = "0%";
  calibrationActions.hidden = false;
  calibrationFinish.hidden = true;
  fingerRow.hidden = true;
  calibrationPanel.classList.remove("is-tapping");
  calibrationPanel.classList.add("is-open");
  calibrationPanel.setAttribute("aria-hidden", "false");
  updatePinchMeter(null);
  state.fitting = true;
  resizeCanvas();
}

export function closeCalibration() {
  state.fitting = false;
  state.calibrationRun = null;
  calibrationPanel.classList.remove("is-open");
  calibrationPanel.setAttribute("aria-hidden", "true");
  resizeCanvas();
}

// Shows the live gap between thumb and finger against the current threshold, so a player can see why a pinch did or did not count.
export function updatePinchMeter(ratio) {
  pinchMeterZone.style.width = `${state.sensitivity / meterRange * 100}%`;
  pinchMeterNeedle.style.opacity = ratio === null ? 0 : 1;
  if (ratio !== null) pinchMeterNeedle.style.left = `${Math.min(99, ratio / meterRange * 100)}%`;
  pinchMeterCopy.textContent = ratio === null ? "Show a hand to test it" : ratio < state.sensitivity ? "Pinch" : "Open";
}

export function beginCalibration() {
  state.calibrationRun = { step: "open", samples: [], openValue: 0, required: 40 };
  calibrationActions.hidden = true;
  calibrationFinish.hidden = true;
  calibrationCopy.textContent = "First, relax your thumb and index finger. Hold them comfortably apart and keep your hand still.";
  calibrationStatus.textContent = sentence("STEP 1 OF 3 · RELAX YOUR HAND");
  calibrationProgress.style.width = "0%";
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function finishCalibration(pinchValue) {
  const openValue = state.calibrationRun.openValue;
  // If both steps look alike there is nothing to learn from, and saving it would break pinching.
  if (openValue - pinchValue < 0.15) {
    state.calibrationRun = null;
    calibrationCopy.textContent = "Your open hand and your pinch looked the same. Face your palm to the camera, keep the hand in view, and try again.";
    calibrationStatus.textContent = sentence("NOT SAVED · YOUR OLD SETTING IS KEPT");
    calibrationProgress.style.width = "0%";
    calibrationActions.hidden = false;
    return;
  }
  const learnedThreshold = pinchValue + (openValue - pinchValue) * 0.42;
  setSensitivity(Math.max(0.24, Math.min(0.54, learnedThreshold)), false);
  state.calibrationRun = { step: "fingers", learned: createFit(), finger: 0, since: null, caught: [] };
  fingerRow.hidden = false;
  calibrationPanel.classList.add("is-tapping");
  askFinger();
}

function askFinger() {
  const run = state.calibrationRun;
  calibrationCopy.textContent = `Hold your hand open and still. Now tap with your ${fingerNames[run.finger]}, three times, the way you would play.`;
  showTaps(0);
}
function showTaps(count) {
  const run = state.calibrationRun;
  [...fingerRow.children].forEach((mark, finger) => {
    mark.classList.toggle("is-now", finger === run.finger);
    mark.classList.toggle("is-done", Boolean(run.caught[finger]));
    mark.querySelector("i").textContent = finger === run.finger ? `${count}/3` : run.caught[finger] ? "✓" : "";
  });
  calibrationStatus.textContent = sentence(`STEP 3 OF 3 · ${fingerNames[run.finger].toUpperCase()}`);
  calibrationProgress.style.width = `${40 + (run.finger + count / 3) * 12}%`;
}

function collectTaps(hand, now) {
  const run = state.calibrationRun;
  if (!hand) return;
  run.side ??= hand.id;
  if (hand.id !== run.side) return;
  run.since ??= now;
  const count = run.learned.add(run.finger, hand, now);
  const passed = count >= run.learned.taps;
  if (!passed && now - run.since < patience) { if (count !== run.count) { run.count = count; showTaps(count); } return; }
  run.caught[run.finger] = count > 0;
  run.finger += 1;
  run.count = 0;
  // Fingers that rested while another one played start fresh.
  run.since = null;
  if (run.finger < 5) { askFinger(); return; }
  const fit = run.learned.fit();
  const missed = fingerNames.filter((_, finger) => !run.caught[finger]);
  if (missed.length < 5) { savePreference(fitKey, JSON.stringify(fit)); useFit(fit); }
  run.finger = -1;
  [...fingerRow.children].forEach((mark, finger) => { mark.classList.remove("is-now"); mark.classList.toggle("is-done", run.caught[finger]); mark.querySelector("i").textContent = run.caught[finger] ? "✓" : "–"; });
  state.calibrationRun = null;
  calibrationCopy.textContent = !missed.length ? "Done. Unstruck now knows your pinch and the taps of all five fingers." : `Done. The camera did not see your ${missed.join(" and your ")} tap. More light and a hand a little closer to the camera help most.`;
  calibrationStatus.textContent = sentence("READY · SAVED ON THIS COMPUTER");
  calibrationProgress.style.width = "100%";
  calibrationFinish.hidden = false;
  showHint("YOUR HAND IS FITTED", "✓", 1800);
}

const pinchRatioOf = (landmarks) => Math.hypot(landmarks[4].x - landmarks[8].x, landmarks[4].y - landmarks[8].y) / palmWidth(landmarks);

export function collectCalibrationFrame(landmarksList, hands = [], now = 0) {
  if (!calibrationPanel.classList.contains("is-open")) return;
  if (!state.calibrationRun && calibrationFinish.hidden && !calibrationActions.hidden) {
    calibrationStatus.textContent = health.light === null || health.light >= 80 ? "Light is good. About 20 seconds." : "It is a little dark. Light in front of you makes fast fingers work.";
  }
  updatePinchMeter(landmarksList.length ? pinchRatioOf(landmarksList[0]) : null);
  if (!state.calibrationRun) return;
  if (state.calibrationRun.step === "fingers") { collectTaps(hands.find((hand) => hand.seenAt === now && (!state.calibrationRun.side || hand.id === state.calibrationRun.side)), now); return; }
  if (!landmarksList.length) {
    calibrationStatus.textContent = sentence(state.calibrationRun.step === "open" ? "STEP 1 OF 3 · SHOW ONE HAND" : "STEP 2 OF 3 · SHOW YOUR PINCH");
    return;
  }
  state.calibrationRun.samples.push(pinchRatioOf(landmarksList[0]));
  const half = state.calibrationRun.required;
  const percent = state.calibrationRun.step === "open"
    ? (state.calibrationRun.samples.length / half) * 20
    : 20 + (state.calibrationRun.samples.length / half) * 20;
  calibrationProgress.style.width = `${Math.min(100, percent)}%`;
  if (state.calibrationRun.samples.length < half) return;
  if (state.calibrationRun.step === "open") {
    state.calibrationRun.openValue = median(state.calibrationRun.samples);
    state.calibrationRun.step = "pinch";
    state.calibrationRun.samples = [];
    calibrationCopy.textContent = "Now gently touch your thumb and index finger together. Hold the pinch until the line completes.";
    calibrationStatus.textContent = sentence("STEP 2 OF 3 · HOLD A COMFORTABLE PINCH");
    return;
  }
  finishCalibration(median(state.calibrationRun.samples));
}
