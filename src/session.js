// Starts the camera and audio, and switches between modes.
import { leaveAcademy, startAcademy, setAcademyStatus } from "./academy.js";
import { clearAlert, setAlert } from "./alerts.js";
import { loadInstrumentSamples, silence, startAudio } from "./audio.js";
import { cancelFlight, inBand, leavePlace, takePlace } from "./band/band.js";
import { closeMenu } from "./clean-screen.js";
import { celebrate, hush } from "./celebrate.js";
import { cameraProblem, closeCamera, openCamera, openMicrophone } from "./devices.js";
import {
  app, calibrationButton, defaultStartLabels, guitarCanvas, guitarFretCopy, guitarNoteCopy,
  launchScreen, modeStartButtons, permissionError, startButton, video,
} from "./dom.js";
import { resetVoiceGesture } from "./gestures.js";
import { launchMode, rememberInstrument, setLaunchMode, startLaunchPreview, stopLaunchPreview } from "./launch.js";
import { filming, toggleFilm } from "./audience.js";
import { openClip } from "./clip.js";
import { clock } from "./recording-format.js";
import { indianVoices } from "./indian.js";
import { prepareIndianSounds } from "./indian-sounds.js";
import { leaveDaily, startDaily } from "./daily.js";
import { begin, leaveLearn, pauseLearn, startSong } from "./learn.js";
import { setMetronome, stopLoop, stopRecording } from "./looper.js";
import {
  academyLessons, instrumentModes, isInstrumentMode, state, strings, voiceNames,
} from "./state.js";
import { clearMisses } from "./misses.js";
import { coach, resetPlaying } from "./play.js";
import { runSetup, setupDone } from "./setup.js";
import { applySmooth, restPacer } from "./smooth.js";
import { cancelDrag, clearAllStringsByClap } from "./strings.js";
import { drawFrame, loadHandTracker, resizeCanvas } from "./tracking.js";
import { hideHint, setMusicActive, setSessionLabel, showHint, toggleSound, toggleStagePanel, toggleToneControls, updateDeck } from "./ui.js";

const createHint = "Pinch with both hands close together, stretch them apart, let go.";

export function handleClapSound(now) {
  if (state.activeMode !== "air-strings" || !state.landmarker) return;
  const clapWindow = 720;
  if (state.academyMode) {
    if (academyLessons[state.academyLessonIndex]?.type !== "clear" || state.academyLessonPassed) return;
    if (state.academyClapAt && now - state.academyClapAt <= clapWindow) {
      state.academyClapAt = 0;
      state.lastClapAt = 0;
      setAcademyStatus("TWO CLAPS DETECTED · LEARNED", true);
    } else {
      state.academyClapAt = now;
      state.lastClapAt = now;
      setAcademyStatus("ONE CLAP · CLAP AGAIN QUICKLY");
      window.setTimeout(() => {
        if (state.academyMode && state.academyClapAt === now && !state.academyLessonPassed) {
          state.academyClapAt = 0;
          setAcademyStatus("ONE CLAP · TRY TWO WITHIN 0.7S");
        }
      }, clapWindow + 40);
    }
    return;
  }
  if (state.pendingClapTimer !== null && now - state.lastClapAt <= clapWindow) {
    window.clearTimeout(state.pendingClapTimer);
    state.pendingClapTimer = null;
    state.lastClapAt = 0;
    clearAllStringsByClap();
    return;
  }
  if (state.pendingClapTimer !== null) window.clearTimeout(state.pendingClapTimer);
  state.lastClapAt = now;
  if (!state.musicActive) {
    setMusicActive(true);
    state.pendingClapTimer = window.setTimeout(() => {
      state.pendingClapTimer = null;
      state.lastClapAt = 0;
    }, clapWindow);
    if (strings.length) showHint("CLAP AGAIN TO CLEAR ALL STRINGS", "👏", clapWindow);
    return;
  }
  showHint("CLAP AGAIN TO CLEAR · SINGLE CLAP PAUSES", "👏", clapWindow);
  state.pendingClapTimer = window.setTimeout(() => {
    state.pendingClapTimer = null;
    state.lastClapAt = 0;
    if (!state.musicActive) return;
    setMusicActive(false);
  }, clapWindow);
}

function isLocked(voice) {
  if (!state.voiceLocked || voice === state.activeMode) return false;
  showHint("INSTRUMENT LOCKED · PRESS K TO UNLOCK", "⊙", 1500);
  return true;
}

// Forget everything about the previous instrument's strings and keys.
export function resetPlayState() {
  const fill = (value) => Array(6).fill(value);
  state.guitarFrets = fill(0);
  state.guitarFretCandidates = fill(0);
  state.guitarFretCandidateAt = fill(-Infinity);
  state.guitarFretCandidateContacts = fill(null);
  state.guitarFretContacts = fill(null);
  state.guitarStringLastPlayedAt = fill(0);
  state.guitarStringLastPluckedAt = fill(-Infinity);
  resetPlaying();
}

export function enterInstrument(voice) {
  if (!instrumentModes.has(voice) || isLocked(voice)) return;
  if (state.academyMode) leaveAcademy();
  state.activeVoice = voice;
  state.activeMode = voice;
  rememberInstrument(voice);
  clearMisses();
  state.musicActive = true;
  state.draft = null;
  cancelDrag();
  resetPlayState();
  guitarCanvas.classList.add("is-visible");
  guitarNoteCopy.textContent = "Ready";
  guitarFretCopy.textContent = "";
  updateDeck();
  restPacer();
  showInstrumentHologram(voice);
  setSessionLabel(state.landmarker ? `${voiceNames[voice]} MODE` : "LOADING HAND TRACKING", state.landmarker ? "is-playing" : "");
  coach(voice);
  if (indianVoices.includes(voice)) prepareIndianSounds();
}

export function showInstrumentHologram(voice) {
  return ensureInstrumentHologram().then((hologram) => hologram.setInstrument(voice)).catch((error) => {
    console.error("Could not load the instrument hologram", error);
    setAlert("hologram", "The 3D instrument could not load. Turn on graphics acceleration in the browser settings, then reload.", "Reload", () => window.location.reload());
  });
}

let hologramLoading = null;

function ensureInstrumentHologram() {
  hologramLoading ??= import("../instrument-renderer.js").then((module) => module.createInstrumentHologram(guitarCanvas, { musical: true })).then((hologram) => {
    state.instrumentHologram = hologram;
    applySmooth();
    guitarCanvas.addEventListener("webglcontextlost", () => setAlert("graphics", "The graphics driver restarted.", "Reload", () => window.location.reload()));
    guitarCanvas.addEventListener("webglcontextrestored", () => clearAlert("graphics"));
    return hologram;
  }).catch((error) => {
    hologramLoading = null;
    throw error;
  });
  return hologramLoading;
}

// The graphics of the first instrument are made while the player still reads. Hand tracking starts after that:
// both at once on one graphics chip made the page stand still for seconds when the first instrument opened.
export const prepareStage = () => ensureInstrumentHologram().then((hologram) => hologram.prepare()).catch((error) => console.warn("The instruments load later", error));

export function startClapDetection(stream) {
  const source = state.audioContext.createMediaStreamSource(stream);
  state.analyser = state.audioContext.createAnalyser();
  state.analyser.fftSize = 512;
  state.analyser.smoothingTimeConstant = 0.12;
  source.connect(state.analyser);
  const samples = new Float32Array(state.analyser.fftSize);
  const monitor = () => {
    if (!state.analyser) return;
    state.analyser.getFloatTimeDomainData(samples);
    let total = 0;
    let peak = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const value = samples[i];
      total += value * value;
      peak = Math.max(peak, Math.abs(value));
    }
    const rms = Math.sqrt(total / samples.length);
    const transient = rms > Math.max(0.075, state.noiseFloor * 3.6) && rms > state.previousRms * 1.65 && peak > 0.15;
    if (state.activeMode === "air-strings" && transient && performance.now() - state.lastClapAt > 220 && performance.now() - state.lastInstrumentAt > 500) {
      handleClapSound(performance.now());
    }
    if (rms < state.noiseFloor * 2.2) state.noiseFloor = state.noiseFloor * 0.94 + rms * 0.06;
    state.previousRms = state.previousRms * 0.35 + rms * 0.65;
    requestAnimationFrame(monitor);
  };
  requestAnimationFrame(monitor);
}

// Claps are a convenience, so a missing or blocked microphone never stops anyone from playing.
export async function ensureClapDetection() {
  if (!state.extras || state.analyser || state.microphonePending) return;
  state.microphonePending = true;
  const microphone = await openMicrophone();
  state.microphonePending = false;
  if (microphone && (state.poweredOff || state.atHome)) { microphone.getTracks().forEach((track) => track.stop()); return; }
  if (!microphone) {
    if (state.activeMode === "air-strings") showHint("NO MICROPHONE · P PAUSES", "⌁", 2400);
    return;
  }
  state.microphoneStream = microphone;
  startClapDetection(microphone);
}

export function returnToAirStrings() {
  if (state.academyMode) leaveAcademy();
  else if (!isInstrumentMode() || isLocked("air-strings")) return;
  enterAirStrings();
}

function enterAirStrings() {
  state.coach = null;
  state.activeMode = "air-strings";
  state.activeVoice = "guitar";
  state.musicActive = true;
  resetVoiceGesture();
  resetPlaying();
  // The music symbols are holograms, also here. Without them Air Strings plays the same.
  guitarCanvas.classList.add("is-visible");
  ensureInstrumentHologram().catch((error) => console.warn("Music symbols are off, because 3D graphics did not start", error));
  updateDeck();
  setSessionLabel(state.landmarker ? "AIR STRINGS READY" : "LOADING HAND TRACKING", state.landmarker ? "is-ready" : "");
  showHint(strings.length ? "SWEEP ACROSS A STRING TO PLAY" : createHint, "⌁", 0);
  ensureClapDetection();
}

// Lessons end where they were opened from, so nobody lands somewhere new.
export function closeLessons() {
  const mode = state.modeBeforeLessons ?? "guitar";
  state.modeBeforeLessons = null;
  switchMode(mode);
}

export function switchMode(mode, plan) {
  if (mode === "academy") {
    if (state.voiceLocked) { isLocked("academy"); return; }
    if (state.stageStarted && !state.academyMode && plan !== "quick") state.modeBeforeLessons = state.activeMode;
    startAcademy(plan);
    ensureClapDetection();
  } else if (mode === "air-strings") {
    if (state.academyMode) leaveAcademy();
    enterAirStrings();
  } else enterInstrument(mode);
}

function watchAudio() {
  state.audioContext.onstatechange = () => {
    if (state.audioContext.state === "running") clearAlert("audio");
    else setAlert("audio", "Sound is paused by the browser.", "Turn on sound", () => state.audioContext.resume());
  };
  state.audioContext.onstatechange();
}

// plan: which lessons to open, or a song for Learn.
function enter(mode, plan) {
  if (typeof plan !== "object") { switchMode(mode, plan); return; }
  state.voiceLocked = false;
  if (mode === "air-strings") enterAirStrings();
  else enterInstrument(mode);
  if (plan.daily) startDaily();
  else startSong(mode, plan);
}

function leaveHome(mode, plan) {
  state.atHome = false;
  setPower(true);
  launchScreen.classList.add("is-dismissed");
  launchScreen.inert = true;
  stopLaunchPreview();
  app.inert = false;
  modeStartButtons.forEach((button) => {
    button.disabled = false;
    button.querySelector("[data-start-label]").textContent = defaultStartLabels.get(button);
  });
  if (plan?.parts) takePlace(mode);
  resizeCanvas();
  enter(mode, plan);
}

// Everything stops: loop, metronome, notes and the camera itself. A recording is saved first.
function rest() {
  if (state.recording) stopRecording();
  stopLoop();
  setMetronome(false);
  resetPlaying();
  closeCamera();
  state.trackedHands = [];
}

const powerButton = document.querySelector("#power-button");
const finale = document.querySelector("#finale");
let performance0 = { at: 0, notes: 0, saved: false };
document.addEventListener("recording-saved", ({ detail }) => {
  performance0.saved = true;
  if (detail?.kind === "video") performance0.film = detail;
  if (state.poweredOff) showSaved();
});

function showSaved() {
  finale.querySelector(".saved").hidden = !performance0.saved;
  finale.querySelector(".clip").hidden = !performance0.film;
}

function setPower(on) {
  state.poweredOff = !on;
  document.body.classList.toggle("is-off", !on);
  powerButton.setAttribute("aria-checked", String(on));
  powerButton.querySelector("strong").textContent = on ? "On" : "Off";
  finale.hidden = on;
  if (on) performance0 = { at: performance.now(), notes: state.notesPlayed, saved: false, film: null };
}

// The On/Off switch. Off ends the performance: silence, camera light out, and the crowd claps if there was something to clap for.
export function turnOff() {
  if (!state.stageStarted || state.atHome || state.poweredOff) return;
  const notes = state.notesPlayed - performance0.notes;
  const seconds = (performance.now() - performance0.at) / 1000;
  rest();
  silence();
  if (state.learning) pauseLearn();
  toggleSound(false);
  toggleToneControls(false);
  toggleStagePanel(false);
  setPower(false);
  hideHint();
  finale.querySelector("h2").textContent = notes >= 24 ? "Bravo!" : notes >= 8 ? "Nicely played" : "Switched off";
  finale.querySelector(".tally").textContent = `${notes >= 8 ? `${notes} notes in ${clock(seconds)}. ` : ""}The camera and the sound are off.`;
  showSaved();
  finale.querySelector(".primary-button").focus({ preventScroll: true });
  if (notes >= 8) celebrate(notes >= 24 ? "crowd" : "few");
  // A film keeps running for the applause.
  if (filming()) window.setTimeout(() => { if (filming()) toggleFilm(); }, notes >= 8 ? 4600 : 0);
}

export async function turnOn() {
  if (!state.poweredOff || state.stageStarting) return;
  state.stageStarting = true;
  hush();
  const copy = finale.querySelector(".tally");
  copy.textContent = "Opening the camera…";
  try {
    await openCamera();
    setPower(true);
    if (state.learning) begin();
    else if (state.activeMode === "air-strings") ensureClapDetection();
  } catch (error) {
    console.error("Could not turn on", error);
    copy.textContent = cameraProblem(error);
  } finally { state.stageStarting = false; }
}

export function connectPower() {
  powerButton.addEventListener("click", () => (state.poweredOff ? turnOn() : turnOff()));
  finale.querySelector(".primary-button").addEventListener("click", turnOn);
  finale.querySelector(".second").addEventListener("click", () => { goHome(); });
  finale.querySelector(".clip").addEventListener("click", () => {
    const film = performance0.film;
    goHome();
    setLaunchMode("recordings");
    openClip(film).catch((error) => console.error("Could not open the short video", error));
  });
  finale.querySelector(".songs").addEventListener("click", () => { goHome(); setLaunchMode("recordings"); });
}

// Back to the launch screen. The camera is off there. The tracker stays ready, so the next start is quick.
export function goHome() {
  if (!state.stageStarted || state.atHome) return;
  const voice = instrumentModes.has(state.activeMode) ? state.activeMode : "guitar";
  leaveLearn();
  leaveDaily();
  if (state.academyMode) leaveAcademy();
  rest();
  toggleSound(false);
  toggleToneControls(false);
  toggleStagePanel(false);
  if (filming()) toggleFilm();
  hush();
  closeMenu();
  const fromBand = inBand();
  leavePlace();
  state.atHome = true;
  app.inert = true;
  launchScreen.inert = false;
  launchScreen.classList.remove("is-dismissed");
  setLaunchMode(fromBand ? "band" : launchMode());
  startLaunchPreview(voice);
}

export async function startStage(mode = "air-strings", sourceButton = startButton, plan = "full") {
  if (state.stageStarting || (state.stageStarted && !state.atHome)) return;
  const first = !state.stageStarted;
  state.stageStarting = true;
  if (!setupDone() && !(await runSetup())) {
    closeCamera();
    state.stageStarting = false;
    return;
  }
  modeStartButtons.forEach((button) => { button.disabled = true; });
  const arriving = plan?.arrive?.();
  sourceButton.querySelector("[data-start-label]").textContent = "Opening camera…";
  permissionError.textContent = "";
  try {
    if (!state.cameraStream?.active) await openCamera();
    if (!state.audioContext) await startAudio();
    if (first) {
      watchAudio();
      loadInstrumentSamples();
      state.stageStarted = true;
      state.modeBeforeLessons = null;
      video.addEventListener("resize", resizeCanvas);
      requestAnimationFrame(drawFrame);
    }
    await arriving;
    leaveHome(mode, plan);
  } catch (error) {
    console.error("Could not start", error);
    permissionError.textContent = cameraProblem(error);
    if (plan?.parts) cancelFlight();
    modeStartButtons.forEach((button) => {
      button.disabled = false;
      button.querySelector("[data-start-label]").textContent = button === sourceButton ? "Try again" : defaultStartLabels.get(button);
    });
    return;
  } finally { state.stageStarting = false; }
  if (first) await finishLoadingTracker();
}

async function finishLoadingTracker() {
  try {
    await loadHandTracker();
    clearAlert("tracker");
    calibrationButton.disabled = false;
    setSessionLabel(state.academyMode ? "LESSONS" : isInstrumentMode() ? `${voiceNames[state.activeMode]} MODE` : "AIR STRINGS READY", isInstrumentMode() && !state.academyMode ? "is-playing" : "is-ready");
  } catch (error) {
    console.error("Hand tracking failed to load", error);
    setSessionLabel("TRACKING UNAVAILABLE");
    setAlert("tracker", "Hand tracking could not load.", "Try again", finishLoadingTracker);
  }
}
