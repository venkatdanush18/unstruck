// Personal pinch calibration.
import {
  calibrationActions, calibrationCopy, calibrationFinish, calibrationPanel, calibrationProgress,
  calibrationStatus, pinchMeterCopy, pinchMeterNeedle, pinchMeterZone,
} from "./dom.js";
import { palmWidth } from "./poses.js";
import { state } from "./state.js";
import { resizeCanvas } from "./tracking.js";
import { setSensitivity, showHint } from "./ui.js";
import { sentence } from "./words.js";

// The meter covers 0 to 1.2 palm widths between thumb and index finger.
const meterRange = 1.2;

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
  calibrationCopy.textContent = "Hold one hand toward the camera. We’ll learn your relaxed hand shape, then your pinch.";
  calibrationStatus.textContent = sentence("TWO QUICK STEPS · ABOUT 4 SECONDS");
  calibrationProgress.style.width = "0%";
  calibrationActions.hidden = false;
  calibrationFinish.hidden = true;
  calibrationPanel.classList.add("is-open");
  calibrationPanel.setAttribute("aria-hidden", "false");
  updatePinchMeter(null);
  resizeCanvas();
}

export function closeCalibration() {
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
  calibrationStatus.textContent = sentence("STEP 1 OF 2 · RELAX YOUR HAND");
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
  state.calibrationRun = null;
  calibrationCopy.textContent = "Done. Unstruck is tuned to your hand spacing. Pinch now to test it on the meter below.";
  calibrationStatus.textContent = sentence(`READY · PINCH SENSITIVITY ${Math.round(state.sensitivity * 100)}%`);
  calibrationProgress.style.width = "100%";
  calibrationFinish.hidden = false;
  showHint("HAND CALIBRATION COMPLETE", "✓", 1800);
}

const pinchRatioOf = (landmarks) => Math.hypot(landmarks[4].x - landmarks[8].x, landmarks[4].y - landmarks[8].y) / palmWidth(landmarks);

export function collectCalibrationFrame(landmarksList) {
  if (!calibrationPanel.classList.contains("is-open")) return;
  updatePinchMeter(landmarksList.length ? pinchRatioOf(landmarksList[0]) : null);
  if (!state.calibrationRun) return;
  if (!landmarksList.length) {
    calibrationStatus.textContent = sentence(state.calibrationRun.step === "open" ? "STEP 1 OF 2 · SHOW ONE HAND" : "STEP 2 OF 2 · SHOW YOUR PINCH");
    return;
  }
  state.calibrationRun.samples.push(pinchRatioOf(landmarksList[0]));
  const half = state.calibrationRun.required;
  const percent = state.calibrationRun.step === "open"
    ? (state.calibrationRun.samples.length / half) * 50
    : 50 + (state.calibrationRun.samples.length / half) * 50;
  calibrationProgress.style.width = `${Math.min(100, percent)}%`;
  if (state.calibrationRun.samples.length < half) return;
  if (state.calibrationRun.step === "open") {
    state.calibrationRun.openValue = median(state.calibrationRun.samples);
    state.calibrationRun.step = "pinch";
    state.calibrationRun.samples = [];
    calibrationCopy.textContent = "Now gently touch your thumb and index finger together. Hold the pinch until the line completes.";
    calibrationStatus.textContent = sentence("STEP 2 OF 2 · HOLD A COMFORTABLE PINCH");
    return;
  }
  finishCalibration(median(state.calibrationRun.samples));
}
