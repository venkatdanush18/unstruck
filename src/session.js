// Starts the camera and audio, and switches between modes.
import { leaveAcademy, startAcademy, setAcademyStatus } from "./academy.js";
import { clearAlert, setAlert } from "./alerts.js";
import { loadInstrumentSamples, startAudio } from "./audio.js";
import { cameraProblem, openCamera, openMicrophone } from "./devices.js";
import {
  app, calibrationButton, defaultStartLabels, guitarCanvas, guitarFretCopy, guitarNoteCopy,
  launchScreen, modeStartButtons, permissionError, startButton, video,
} from "./dom.js";
import { resetVoiceGesture } from "./gestures.js";
import { stopLaunchPreview } from "./launch.js";
import {
  academyLessons, instrumentModes, isInstrumentMode, state, strings, voiceNames,
} from "./state.js";
import { coach, resetPlaying } from "./play.js";
import { cancelDrag, clearAllStringsByClap } from "./strings.js";
import { drawFrame, loadHandTracker, resizeCanvas } from "./tracking.js";
import { setMusicActive, setSessionLabel, showHint, updateDeck } from "./ui.js";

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
  state.musicActive = true;
  state.draft = null;
  cancelDrag();
  resetPlayState();
  guitarCanvas.classList.add("is-visible");
  guitarNoteCopy.textContent = "Ready";
  guitarFretCopy.textContent = "";
  updateDeck();
  showInstrumentHologram(voice);
  setSessionLabel(state.landmarker ? `${voiceNames[voice]} MODE` : "LOADING HAND TRACKING", state.landmarker ? "is-playing" : "");
  coach(voice);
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
    guitarCanvas.addEventListener("webglcontextlost", () => setAlert("graphics", "The graphics driver restarted.", "Reload", () => window.location.reload()));
    guitarCanvas.addEventListener("webglcontextrestored", () => clearAlert("graphics"));
    return hologram;
  }).catch((error) => {
    hologramLoading = null;
    throw error;
  });
  return hologramLoading;
}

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
export async function ensureClapDetection(stream = null) {
  if (!state.extras || state.analyser || state.microphonePending) return;
  state.microphonePending = true;
  const microphone = stream || await openMicrophone();
  state.microphonePending = false;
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

export async function startStage(mode = "air-strings", sourceButton = startButton, plan = "full") {
  if (state.stageStarted || state.stageStarting) return;
  state.stageStarting = true;
  modeStartButtons.forEach((button) => { button.disabled = true; });
  sourceButton.querySelector("[data-start-label]").textContent = "Opening camera…";
  permissionError.textContent = "";
  try {
    const microphone = await openCamera(state.extras && ["air-strings", "academy"].includes(mode));
    if (!state.audioContext) await startAudio();
    watchAudio();
    loadInstrumentSamples();
    state.stageStarted = true;
    state.modeBeforeLessons = null;
    if (microphone) ensureClapDetection(microphone);
    launchScreen.classList.add("is-dismissed");
    launchScreen.inert = true;
    stopLaunchPreview();
    app.inert = false;
    resizeCanvas();
    video.addEventListener("resize", resizeCanvas);
    switchMode(mode, plan);
    requestAnimationFrame(drawFrame);
  } catch (error) {
    console.error("Could not start", error);
    permissionError.textContent = cameraProblem(error);
    modeStartButtons.forEach((button) => {
      button.disabled = false;
      button.querySelector("[data-start-label]").textContent = button === sourceButton ? "Try again" : defaultStartLabels.get(button);
    });
    return;
  } finally { state.stageStarting = false; }
  await finishLoadingTracker();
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
