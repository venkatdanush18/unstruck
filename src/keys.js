// Keyboard and foot-pedal control. Pedals that send keys (page turners, MIDI-to-key adapters) use the same map.
import { toggleFilm } from "./audience.js";
import { closeCalibration, openCalibration } from "./calibration.js";
import { toggleDiagnostics } from "./diagnostics.js";
import { calibrationPanel, guidePanel, launchInstrumentButtons, launchPlayButton, quickStartButton, rack, stagePanel, startButton, toneControls } from "./dom.js";
import { resetVoiceGesture, toggleVoiceLock } from "./gestures.js";
import { setMetronome, setTempo, startRecording, stopRecording, toggleLoop, undoLayer } from "./looper.js";
import { kickPedal } from "./play.js";
import { begin, changeSpeed, learn } from "./learn.js";
import { closeGuide, guideFor, openGuide } from "./guide.js";
import { launchMode } from "./launch.js";
import { closeLessons, goHome, returnToAirStrings, switchMode, turnOff, turnOn } from "./session.js";
import { stepSong, stopEverything } from "./stage.js";
import { instrumentModes, state } from "./state.js";
import { chooseSound, hideHint, setEasyPlay, setFingers, setMusicActive, showHint, toggleSound, toggleStagePanel, toggleToneControls } from "./ui.js";

const modes = ["air-strings", ...instrumentModes];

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
  v: toggleFilm,
  u: undoLayer,
  g: () => toggleStagePanel(),
  x: stopEverything,
  m: () => setMetronome(!state.metroEnabled),
  k: toggleVoiceLock,
  c: toggleCalibration,
  a: toggleAcademy,
  f: () => setFingers(!state.fingers),
  s: () => toggleSound(),
  d: toggleDiagnostics,
  e: () => setEasyPlay(!state.assist),
  t: () => chooseSound(),
  p: () => { if (state.activeMode === "air-strings" && !state.academyMode) setMusicActive(!state.musicActive); },
  arrowup: () => setTempo(state.tempo + 2),
  arrowdown: () => setTempo(state.tempo - 2),
  // Page-turner pedals go through the set list, or through the instruments when there is none.
  pageup: () => { if (!stepSong(-1)) stepMode(-1); },
  pagedown: () => { if (!stepSong(1)) stepMode(1); },
};

function closeTopPanel() {
  if (guidePanel.classList.contains("is-open")) closeGuide();
  else if (toneControls.classList.contains("is-open")) toggleToneControls(false);
  else if (calibrationPanel.classList.contains("is-open")) closeCalibration();
  else if (rack.classList.contains("is-open")) toggleSound(false);
  else if (stagePanel.classList.contains("is-open")) toggleStagePanel(false);
  else if (state.academyMode) closeLessons();
  else if (state.learning || state.daily) goHome();
}

// Learning needs few keys, and none that would change the instrument under the song.
const learnActions = {
  enter: () => begin(),
  arrowup: () => changeSpeed(1),
  arrowdown: () => changeSpeed(-1),
  w: () => begin({ mode: { tap: "wait", wait: "time", time: "tap" }[learn.mode], listening: false }),
  l: () => begin({ listening: !learn.listening }),
  v: toggleFilm,
  d: toggleDiagnostics,
  x: stopEverything,
};

export function handleKeyDown(event) {
  if (event.key === "Shift" && state.extras && state.stageStarted && !event.repeat) {
    state.switchHeld = true;
    if (state.activeMode !== "air-strings" && !state.academyMode) showHint(state.voiceLocked ? "INSTRUMENT LOCKED · K UNLOCKS" : "SHOW THE POSE OF THE NEXT INSTRUMENT", "⇧", 0);
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("input, select, textarea")) return;
  const key = event.key.toLowerCase();
  if (document.querySelector("dialog[open]")) return;
  if (key === "escape") { closeTopPanel(); return; }
  if (event.repeat && !key.startsWith("arrow")) return;
  if (key === "h" || key === "?") { if (guidePanel.classList.contains("is-open")) closeGuide(); else openGuide(state.stageStarted && !state.atHome ? guideFor(state.activeMode) : undefined); return; }
  if (guidePanel.classList.contains("is-open")) return;
  // event.code keeps the number row working while Shift is held and on keyboards where digits need Shift.
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(event.code)?.[1];
  if (!state.stageStarted || state.atHome) {
    if (launchMode() === "recordings") return;
    if (launchMode() === "band") {
      if (key === "enter" && !event.target.closest?.("button")) document.querySelector("#launch-join-button").click();
      return;
    }
    if (key === "enter" && launchMode() === "stage" && !event.target.closest?.("button")) { launchPlayButton.click(); return; }
    if (digit === "0") { if (launchMode() === "stage") startButton.click(); }
    else if (digit) { if (Number(digit) <= instrumentModes.size) launchInstrumentButtons[Number(digit) - 1].click(); }
    else if (key === "a") quickStartButton.click();
    return;
  }
  if (key === "o") { if (state.poweredOff) turnOn(); else turnOff(); event.preventDefault(); return; }
  if (state.poweredOff) return;
  if (state.daily) return;
  if (state.learning) {
    // Enter on a focused button already presses that button.
    if (key === "enter" && event.target.closest?.("button")) return;
    if (key === " " && state.activeMode === "drums") kickPedal();
    else if (Object.hasOwn(learnActions, key)) learnActions[key]();
    else return;
    event.preventDefault();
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
