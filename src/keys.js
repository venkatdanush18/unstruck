// Keyboard and foot-pedal control. Pedals that send keys (page turners, MIDI-to-key adapters) use the same map.
import { closeCalibration, openCalibration } from "./calibration.js";
import { toggleDiagnostics } from "./diagnostics.js";
import { calibrationPanel, guidePanel, launchInstrumentButtons, quickStartButton, rack, startButton, toneControls } from "./dom.js";
import { resetVoiceGesture, toggleVoiceLock } from "./gestures.js";
import { setMetronome, setTempo, startRecording, stopRecording, toggleLoop } from "./looper.js";
import { kickPedal } from "./play.js";
import { closeLessons, returnToAirStrings, switchMode } from "./session.js";
import { instrumentEntryMap, state } from "./state.js";
import { chooseSound, closeGuide, hideHint, openGuide, setEasyPlay, setMusicActive, showHint, toggleSound, toggleToneControls } from "./ui.js";

const modes = ["air-strings", ...instrumentEntryMap.map((entry) => entry.voice)];

function stepMode(direction) {
  const next = modes[(modes.indexOf(state.activeMode) + direction + modes.length) % modes.length];
  if (next === "air-strings") returnToAirStrings();
  else switchMode(next);
}

export function toggleAcademy() {
  if (state.academyMode) closeLessons();
  else {
    closeCalibration();
    toggleSound(false);
    toggleToneControls(false);
    switchMode("academy");
  }
}

export function toggleCalibration() {
  if (calibrationPanel.classList.contains("is-open")) closeCalibration();
  else {
    toggleSound(false);
    toggleToneControls(false);
    openCalibration();
  }
}

const actions = {
  r: () => state.recording ? stopRecording() : startRecording(),
  l: toggleLoop,
  m: () => setMetronome(!state.metroEnabled),
  k: toggleVoiceLock,
  c: toggleCalibration,
  a: toggleAcademy,
  s: () => toggleSound(),
  d: toggleDiagnostics,
  e: () => setEasyPlay(!state.assist),
  t: () => chooseSound(),
  p: () => { if (state.activeMode === "air-strings" && !state.academyMode) setMusicActive(!state.musicActive); },
  arrowup: () => setTempo(state.tempo + 2),
  arrowdown: () => setTempo(state.tempo - 2),
  pageup: () => stepMode(-1),
  pagedown: () => stepMode(1),
};

function closeTopPanel() {
  if (guidePanel.classList.contains("is-open")) closeGuide();
  else if (toneControls.classList.contains("is-open")) toggleToneControls(false);
  else if (calibrationPanel.classList.contains("is-open")) closeCalibration();
  else if (rack.classList.contains("is-open")) toggleSound(false);
  else if (state.academyMode) closeLessons();
}

export function handleKeyDown(event) {
  if (event.key === "Shift" && state.extras && state.stageStarted && !event.repeat) {
    state.switchHeld = true;
    if (state.activeMode !== "air-strings" && !state.academyMode) showHint(state.voiceLocked ? "INSTRUMENT LOCKED · K UNLOCKS" : "SHOW THE POSE OF THE NEXT INSTRUMENT", "⇧", 0);
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("input, select, textarea")) return;
  const key = event.key.toLowerCase();
  if (key === "escape") { closeTopPanel(); return; }
  if (event.repeat && !key.startsWith("arrow")) return;
  if (key === "h" || key === "?") { if (guidePanel.classList.contains("is-open")) closeGuide(); else openGuide(); return; }
  if (guidePanel.classList.contains("is-open")) return;
  // event.code keeps the number row working while Shift is held and on keyboards where digits need Shift.
  const digit = /^(?:Digit|Numpad)([0-6])$/.exec(event.code)?.[1];
  if (!state.stageStarted) {
    if (digit === "0") startButton.click();
    else if (digit) launchInstrumentButtons[Number(digit) - 1].click();
    else if (key === "a") quickStartButton.click();
    return;
  }
  if (key === " " && state.activeMode === "drums" && !state.academyMode) kickPedal();
  else if (digit === "0") returnToAirStrings();
  else if (digit) switchMode(modes[Number(digit)]);
  else if (Object.hasOwn(actions, key)) actions[key]();
  else return;
  event.preventDefault();
}

export function releaseSwitchKey() {
  if (!state.switchHeld) return;
  state.switchHeld = false;
  resetVoiceGesture();
  if (state.stageStarted) hideHint();
}
