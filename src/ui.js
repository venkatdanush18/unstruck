// On-screen labels, hints and simple control-deck state.
import {
  academyButton, centerMessage, clearStringsButton, extrasButton, gestureHint, guitarHud, hintCopy, hintSymbol,
  droneButton, easyPlayButton, easyPlayCopy, fingersButton, fingersCopy, fingersTitle, instrumentExitButton, knobs, rack, rackTitle, scaleButton, scaleLabel, sensitivityCopy, sessionLabel, sessionState,
  smoothingCopy, soundButton, soundButtons, soundList, stageButton, stagePanel, toneButton, toneControls, voiceButtons, voiceLockButton, voiceLockStatus,
} from "./dom.js";
import { droneVoices } from "./indian.js";
import { stopDrone } from "./indian-sounds.js";
import { stopLoop, stopRecording } from "./looper.js";
import { savePreference } from "./preferences.js";
import { instrumentSounds, isInstrumentMode, scaleModes, state, strings, tone, voiceNames } from "./state.js";
import { cancelDrag } from "./strings.js";
import { sentence } from "./words.js";

export function updateSensitivityUI() {
  sensitivityCopy.textContent = `${Math.round(state.sensitivity * 100)}%`;
  smoothingCopy.textContent = `${Math.round(state.smoothing * 100)}%`;
}

export function setSensitivity(nextValue, announce = true) {
  state.sensitivity = Math.max(0.22, Math.min(0.62, Math.round(nextValue * 100) / 100));
  savePreference("resonance-pinch-sensitivity", String(state.sensitivity));
  updateSensitivityUI();
  if (announce) showHint(`PINCH SENSITIVITY ${Math.round(state.sensitivity * 100)}%`, "⌁", 1300);
}

export function setSmoothing(value) {
  state.smoothing = Math.max(0, Math.min(1, Math.round(value * 10) / 10));
  savePreference("resonance-smoothing", String(state.smoothing));
  updateSensitivityUI();
  showHint(state.smoothing < 0.3 ? "LESS SMOOTHING · FASTER, MORE JITTER" : state.smoothing > 0.7 ? "MORE SMOOTHING · STEADIER, MORE DELAY" : `SMOOTHING ${Math.round(state.smoothing * 100)}%`, "⌁", 1500);
}

export function updateScaleUI() { scaleLabel.textContent = sentence(scaleModes[state.activeScaleIndex].label); }

export function cycleScale() {
  state.activeScaleIndex = (state.activeScaleIndex + 1) % scaleModes.length;
  updateScaleUI();
  showHint(`KEY · ${scaleModes[state.activeScaleIndex].label}`, "♪", 1500);
}

export function showHint(text, symbol = "⌁", duration = 2600) {
  hintCopy.textContent = sentence(text);
  hintSymbol.textContent = symbol;
  gestureHint.classList.add("is-visible");
  clearTimeout(state.hintTimer);
  if (duration > 0) state.hintTimer = setTimeout(() => gestureHint.classList.remove("is-visible"), duration);
}

export function hideHint() {
  clearTimeout(state.hintTimer);
  gestureHint.classList.remove("is-visible");
}

export function setSessionLabel(label, state = "") {
  sessionLabel.textContent = sentence(label);
  sessionState.classList.remove("is-ready", "is-playing");
  if (state) sessionState.classList.add(state);
}

export function setMusicActive(active) {
  state.musicActive = active;
  if (!state.musicActive) {
    if (state.pendingClapTimer !== null) window.clearTimeout(state.pendingClapTimer);
    state.pendingClapTimer = null;
    state.lastClapAt = 0;
    state.draft = null;
    cancelDrag();
    if (state.recording) stopRecording();
    if (state.loopPlaying) stopLoop();
  }
  centerMessage.classList.toggle("is-visible", !state.musicActive && strings.length === 0);
  if (state.musicActive) {
    setSessionLabel("MUSIC MODE", "is-playing");
    showHint(strings.length ? "SWEEP ACROSS A STRING TO PLAY" : "PINCH BOTH HANDS CLOSE · STRETCH APART · LET GO", "⌁", 3600);
  } else {
    setSessionLabel("AIR STRINGS PAUSED", "is-ready");
    showHint("PAUSED · PRESS P TO RESUME", "⌁", 0);
  }
}

// Brings every control on the deck in line with the current mode. The deck itself never moves or hides.
export function updateDeck() {
  const playing = isInstrumentMode() && !state.academyMode;
  const airStrings = state.activeMode === "air-strings" && !state.academyMode;
  document.body.classList.toggle("is-instrument-mode", playing);
  document.body.classList.toggle("is-air-strings-mode", airStrings);
  document.body.classList.toggle("is-academy-mode", state.academyMode);
  guitarHud.classList.toggle("is-visible", playing);
  centerMessage.classList.toggle("is-visible", airStrings && strings.length === 0);
  for (const button of [instrumentExitButton, ...voiceButtons]) {
    const selected = button === instrumentExitButton ? airStrings : playing && button.dataset.voice === state.activeMode;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
  clearStringsButton.hidden = !airStrings || strings.length === 0;
  academyButton.classList.toggle("is-active", state.academyMode);
  academyButton.setAttribute("aria-pressed", String(state.academyMode));
  // Drums have no pitch, so a key or Easy play would do nothing there.
  scaleButton.disabled = playing && state.activeMode === "drums";
  easyPlayButton.disabled = !playing || drumVoices.has(state.activeMode);
  droneButton.hidden = !playing || !droneVoices.has(state.activeMode);
  droneButton.setAttribute("aria-checked", String(state.drone));
  updateFingersUI();
  updateSoundUI();
  voiceLockButton.classList.toggle("is-active", state.voiceLocked);
  voiceLockButton.setAttribute("aria-pressed", String(state.voiceLocked));
  voiceLockStatus.textContent = state.voiceLocked ? "Only the lock can change it" : "Off";
}

const drumVoices = new Set(["drums", "dholak", "tabla"]);

// The tanpura that plays softly behind sitar and harmonium.
export function setDrone(on) {
  state.drone = on;
  savePreference("unstruck-tanpura", on ? "1" : "0");
  if (!on) stopDrone();
  droneButton.setAttribute("aria-checked", String(on));
}

// Lowest value, highest value and step of each knob.
const knobRange = { amp: [0.24, 0.92, 0.04], sustain: [0.5, 1.8, 0.05], room: [0, 0.48, 0.02], vibrato: [0, 0.9, 0.05] };

export function updateToneUI() {
  for (const knob of knobs) {
    const name = knob.dataset.knob;
    const [low, high] = knobRange[name];
    const share = (tone[name] - low) / (high - low);
    const text = `${Math.round(tone[name] * 100)}%`;
    knob.style.setProperty("--turn", share.toFixed(3));
    knob.setAttribute("aria-valuenow", String(Math.round(share * 100)));
    knob.setAttribute("aria-valuetext", text);
    knob.querySelector("output").textContent = text;
  }
  if (state.masterGain && state.audioContext) state.masterGain.gain.setTargetAtTime(tone.amp, state.audioContext.currentTime, 0.04);
  if (state.roomGain && state.audioContext) state.roomGain.gain.setTargetAtTime(tone.room, state.audioContext.currentTime, 0.06);
}

// share: where the knob points, 0 to 1.
function turnKnob(name, share) {
  const [low, high] = knobRange[name];
  tone[name] = low + Math.max(0, Math.min(1, share)) * (high - low);
  updateToneUI();
}

// Knobs turn by dragging up or down, with the mouse wheel, or with the arrow keys. A double-click puts the default back.
export function connectKnobs() {
  const defaults = { ...tone };
  for (const knob of knobs) {
    const name = knob.dataset.knob;
    const [low, high, step] = knobRange[name];
    const share = () => (tone[name] - low) / (high - low);
    const nudge = step / (high - low);
    let drag = null;
    knob.addEventListener("pointerdown", (event) => {
      drag = { y: event.clientY, from: share() };
      knob.setPointerCapture(event.pointerId);
    });
    knob.addEventListener("pointermove", (event) => { if (drag) turnKnob(name, drag.from + (drag.y - event.clientY) / (knob.offsetHeight * 1.6)); });
    for (const end of ["pointerup", "pointercancel"]) knob.addEventListener(end, () => { drag = null; });
    knob.addEventListener("wheel", (event) => {
      event.preventDefault();
      turnKnob(name, share() - Math.sign(event.deltaY) * nudge);
    }, { passive: false });
    knob.addEventListener("dblclick", () => turnKnob(name, (defaults[name] - low) / (high - low)));
    knob.addEventListener("keydown", (event) => {
      const next = { ArrowUp: share() + nudge, ArrowRight: share() + nudge, ArrowDown: share() - nudge, ArrowLeft: share() - nudge, Home: 0, End: 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      turnKnob(name, next);
    });
  }
}

export function adjustTone(control, direction) {
  if (control === "smoothing") setSmoothing(state.smoothing + direction * 0.1);
  else setSensitivity(state.sensitivity + direction * 0.04);
}

// The panels share the space beside the camera, so opening one closes the other.
function openPanel(panel, button, open) {
  panel.classList.toggle("is-open", open);
  panel.setAttribute("aria-hidden", String(!open));
  button.setAttribute("aria-expanded", String(open));
}

export function toggleToneControls(open = !toneControls.classList.contains("is-open")) {
  if (open) { openPanel(rack, soundButton, false); openPanel(stagePanel, stageButton, false); }
  openPanel(toneControls, toneButton, open);
}

export function toggleSound(open = !rack.classList.contains("is-open")) {
  if (open) { openPanel(toneControls, toneButton, false); openPanel(stagePanel, stageButton, false); }
  openPanel(rack, soundButton, open);
}

export function toggleStagePanel(open = !stagePanel.classList.contains("is-open")) {
  if (open) { openPanel(toneControls, toneButton, false); openPanel(rack, soundButton, false); }
  openPanel(stagePanel, stageButton, open);
}

// Extra gestures add poses, claps, mutes and moving strings on top of plain playing.
export function setExtras(on, keep = true) {
  state.extras = on;
  if (keep) savePreference("resonance-extra-gestures", on ? "1" : "");
  document.body.classList.toggle("has-extras", on);
  extrasButton.setAttribute("aria-checked", String(on));
}

function updateSoundUI() {
  const voice = isInstrumentMode() && !state.academyMode ? state.activeMode : null;
  const sounds = instrumentSounds[voice] || [];
  rackTitle.textContent = voice ? `${voiceNames[voice][0]}${voiceNames[voice].slice(1).toLowerCase()} sound` : "Sound";
  soundList.hidden = !voice;
  soundButtons.forEach((button, index) => {
    const [id, label] = sounds[index] || [];
    button.hidden = !id;
    button.textContent = label || "";
    button.classList.toggle("is-selected", Boolean(id) && id === state.sounds[voice]);
    button.setAttribute("aria-pressed", String(Boolean(id) && id === state.sounds[voice]));
  });
}

// index: which of the current instrument's sounds. Without one, the next in the list.
export function chooseSound(index = null) {
  if (!isInstrumentMode() || state.academyMode) return;
  const sounds = instrumentSounds[state.activeMode];
  const next = sounds[index ?? (sounds.findIndex(([id]) => id === state.sounds[state.activeMode]) + 1) % sounds.length];
  if (!next) return;
  state.sounds[state.activeMode] = next[0];
  updateSoundUI();
  showHint(`${voiceNames[state.activeMode]} · ${next[1].toUpperCase()}`, "∿", 1200);
}

// Takes the sounds of a saved setup. Anything missing or unknown keeps what is set now.
export function loadSounds(sounds) {
  for (const [voice, id] of Object.entries(sounds)) {
    if (instrumentSounds[voice]?.some(([known]) => known === id)) state.sounds[voice] = id;
  }
  updateSoundUI();
}

function updateFingersUI() {
  const drums = drumVoices.has(state.activeMode);
  fingersButton.hidden = !["guitar", "metal", "bass", "drums", "dholak", "tabla", "sitar"].includes(state.activeMode);
  fingersButton.setAttribute("aria-checked", String(state.fingers));
  fingersTitle.textContent = drums ? state.activeMode === "drums" ? "One finger, one drum" : "One finger, one stroke" : "One finger, one string";
  fingersCopy.textContent = state.fingers ? drums ? "Move the whole hand to hit where you aim" : "Move the whole hand to strum" : drums ? "You hit the drum under your hand" : "You pluck the strings you cross";
}

// Finger playing: each finger has its own string or drum.
export function setFingers(on, announce = true) {
  state.fingers = on;
  state.fingerLights = [];
  savePreference("unstruck-fingers", on ? "1" : "0");
  updateFingersUI();
  if (announce) showHint(on ? "FINGER PLAYING ON · ONE FINGER FOR EACH STRING OR DRUM" : "FINGER PLAYING OFF · MOVE YOUR WHOLE HAND", "♪", 2400);
}

// keep: remember the choice for next time. A lesson only borrows it.
export function setEasyPlay(on, announce = true, keep = true) {
  state.assist = on;
  state.chord = null;
  state.chordZone = null;
  if (keep) savePreference("resonance-easy-play", on ? "1" : "0");
  easyPlayButton.setAttribute("aria-checked", String(on));
  easyPlayCopy.textContent = on ? "Chords and notes stay in key" : "Every fret and key is free";
  if (announce) showHint(on ? "EASY PLAY ON · CHORDS AND NOTES STAY IN KEY" : "EASY PLAY OFF · FRET SINGLE STRINGS, EVERY KEY IS FREE", "♪", 2400);
}
