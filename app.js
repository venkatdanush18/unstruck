// Entry point: connects the page controls to the modules in src/.
import { advanceAcademy, stepAcademy, updateAcademyLaunchCopy } from "./src/academy.js";
import { beginCalibration, closeCalibration, resetFit } from "./src/calibration.js";
import { chooseCamera, watchDevices } from "./src/devices.js";
import { toggleDiagnostics } from "./src/diagnostics.js";
import {
  academyBackButton, academyButton, academyNextButton, academySkipButton,
  calibrationButton, cameraSelect, diagnosticsButton, droneButton, easyPlayButton, extrasButton, fingersButton, clearStringsButton, guidePanel,
  instrumentExitButton, launchInstrumentButtons, loopButton, metronomeButton, midiButton, midiSelect,
  launchPlayButton, playfield, quickStartButton, recordButton, scaleButton, setupImportFile, setupSaveButton,
  setupSelect, soundButton, soundButtons, startButton, swapHandsInput, toneButton, undoButton, voiceButtons, voiceLockButton,
} from "./src/dom.js";
import { toggleVoiceLock } from "./src/gestures.js";
import { handleKeyDown, releaseSwitchKey, toggleAcademy, toggleCalibration } from "./src/keys.js";
import { connectColors } from "./src/color-picker.js";
import { connectCelebration } from "./src/celebrate.js";
import { closeGuide, connectGuide, guideFor, openGuide } from "./src/guide.js";
import { connectCleanScreen } from "./src/clean-screen.js";
import { connectBand, joinFlight, songOf } from "./src/band/band.js";
import { connectClip } from "./src/clip.js";
import { connectLibrary, drawRecordings, stopRecordingPlayback } from "./src/library.js";
import { connectVoice } from "./src/voice.js";
import { connectLaunch, launchInstrument, launchMode, setLaunchMode, showLaunchInstrument, startLaunchPreview } from "./src/launch.js";
import { connectDaily } from "./src/daily.js";
import { begin, connectLearn, onLeave } from "./src/learn.js";
import {
  clearRecordedTake, setMetronome, setTempo, startRecording, stopRecording, toggleLoop,
  undoLayer, updateRecordingUI, updateTempoUI,
} from "./src/looper.js";
import { chooseMidiOutput, toggleMidiOutput } from "./src/midi.js";
import { connectLooks } from "./src/looks.js";
import { connectLogin } from "./src/account/login.js";
import { connectMotion } from "./src/motion.js";
import { restHands } from "./src/play.js";
import { savePreference } from "./src/preferences.js";
import { connectSmooth } from "./src/smooth.js";
import { closeLessons, connectPower, ensureClapDetection, goHome, prepareStage, returnToAirStrings, startStage, switchMode } from "./src/session.js";
import { runSetup } from "./src/setup.js";
import { exportSetups, importSetups, loadPerformanceSetup, refreshPresetSelect, savePerformanceSetup } from "./src/setups.js";
import { connectStage, firstVoice, openSong } from "./src/stage.js";
import { state } from "./src/state.js";
import { clearAllStringsByClap } from "./src/strings.js";
import { loadHandTracker, resizeCanvas } from "./src/tracking.js";
import {
  adjustTone, chooseSound, connectKnobs, cycleScale, setDrone, setEasyPlay, setExtras, setFingers, setSensitivity, showHint,
  toggleSound, toggleToneControls, updateDeck, updateScaleUI, updateSensitivityUI, updateToneUI,
} from "./src/ui.js";

const onClick = (target, action) => (typeof target === "string" ? document.querySelector(target) : target).addEventListener("click", action);

// Launch screen
onClick(quickStartButton, () => startStage("academy", quickStartButton, "quick"));
onClick(startButton, () => startStage("air-strings", startButton));
onClick(launchPlayButton, () => startStage(launchInstrument(), launchPlayButton));
// In Learn an instrument shows its lessons; on stage it opens right away.
launchInstrumentButtons.forEach((button) => onClick(button, () => {
  if (launchMode() === "learn") showLaunchInstrument(button.dataset.launchInstrument);
  else startStage(button.dataset.launchInstrument, button);
}));
onClick("#launch-set-button", async (event) => {
  await startStage(firstVoice(), event.currentTarget);
  if (state.stageStarted && !state.atHome) openSong(0);
});
connectLibrary();
connectClip();
const joinButton = document.querySelector("#launch-join-button");
connectBand((voice) => {
  if (state.stageStarting) return;
  startStage(voice, joinButton, { ...songOf(voice), arrive: () => joinFlight(voice) });
});
connectMotion();
connectLogin();
connectLaunch((voice, song, button) => startStage(voice, button, song), drawRecordings, stopRecordingPlayback);
connectLearn();
onLeave(goHome);
connectDaily(goHome);
connectStage();
connectPower();
connectCleanScreen({ home: goHome, again: () => begin(), listen: () => begin({ listening: true }), how: () => openGuide(guideFor(state.activeMode)) });
connectVoice();
connectCelebration();
connectColors();
onClick("#home-button", goHome);

connectLooks();

// Instruments and lock
onClick(droneButton, () => setDrone(!state.drone));
voiceButtons.forEach((button) => onClick(button, () => switchMode(button.dataset.voice)));
onClick(instrumentExitButton, returnToAirStrings);
onClick(voiceLockButton, toggleVoiceLock);

// Looper, metronome, key, sounds, MIDI
onClick(recordButton, () => state.recording ? stopRecording() : startRecording());
onClick(loopButton, toggleLoop);
onClick("#clear-take-button", clearRecordedTake);
onClick(undoButton, undoLayer);
onClick(metronomeButton, () => setMetronome(!state.metroEnabled));
onClick("#tempo-down", () => setTempo(state.tempo - 2));
onClick("#tempo-up", () => setTempo(state.tempo + 2));
onClick(scaleButton, cycleScale);
soundButtons.forEach((button, index) => onClick(button, () => chooseSound(index)));
onClick(easyPlayButton, () => setEasyPlay(!state.assist));
onClick(fingersButton, () => setFingers(!state.fingers));
connectKnobs();
onClick(midiButton, toggleMidiOutput);
midiSelect.addEventListener("change", () => chooseMidiOutput(midiSelect.value));

// Panels
onClick(soundButton, () => toggleSound());
onClick("#sound-close", () => toggleSound(false));
onClick(extrasButton, () => {
  setExtras(!state.extras);
  updateAcademyLaunchCopy();
  if (state.activeMode === "air-strings") ensureClapDetection();
});
onClick(toneButton, () => toggleToneControls());
onClick("#tone-close", () => toggleToneControls(false));
document.querySelectorAll("[data-tune]").forEach((button) => onClick(button, () => adjustTone(button.dataset.tune, Number(button.dataset.step))));
swapHandsInput.checked = state.swapHands;
swapHandsInput.addEventListener("change", () => {
  state.swapHands = swapHandsInput.checked;
  savePreference("resonance-swap-hands", state.swapHands ? "1" : "");
  showHint(state.swapHands ? "RIGHT HAND FRETS · LEFT HAND PLAYS" : "LEFT HAND FRETS · RIGHT HAND PLAYS", "⌁", 2000);
});
cameraSelect.addEventListener("change", () => chooseCamera(cameraSelect.value));
onClick(setupSaveButton, savePerformanceSetup);
setupSelect.addEventListener("change", () => loadPerformanceSetup(setupSelect.value));
onClick("#setup-export-button", exportSetups);
onClick("#setup-import-button", () => setupImportFile.click());
setupImportFile.addEventListener("change", async () => {
  await importSetups(setupImportFile.files[0]);
  setupImportFile.value = "";
});
onClick(clearStringsButton, clearAllStringsByClap);

// Help, statistics, calibration, lessons
document.querySelectorAll("[data-guide]").forEach((button) => onClick(button, () => openGuide(button.dataset.guide === "now" ? guideFor(state.activeMode) : button.dataset.guide)));
connectGuide((place) => {
  goHome();
  if (place === "learn") { setLaunchMode("learn"); startStage("academy", quickStartButton, "quick"); }
  else if (place.startsWith("mode-")) setLaunchMode(place.slice(5));
  else { setLaunchMode("learn"); showLaunchInstrument(place); }
});
onClick("#guide-close", closeGuide);
onClick(guidePanel, (event) => { if (event.target === guidePanel) closeGuide(); });
onClick(diagnosticsButton, toggleDiagnostics);
onClick(calibrationButton, toggleCalibration);
onClick("#calibration-close", closeCalibration);
onClick("#setup-again-button", () => { toggleToneControls(false); runSetup(); });
// Another panel takes its place, instead of opening behind it.
for (const other of ["#sound-button", "#stage-button", "#tone-button"]) document.querySelector(other).addEventListener("click", closeCalibration, true);
onClick("#calibration-start", beginCalibration);
onClick("#calibration-default", () => {
  setSensitivity(0.36, false);
  resetFit();
  closeCalibration();
  showHint("USUAL HAND SETTINGS RESTORED", "⌁", 1400);
});
onClick("#calibration-finish", closeCalibration);
onClick(academyButton, toggleAcademy);
onClick(academyNextButton, advanceAcademy);
onClick(academySkipButton, () => stepAcademy(1));
onClick(academyBackButton, () => stepAcademy(-1));
onClick("#academy-home-button", closeLessons);

window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", (event) => { if (event.key === "Shift") releaseSwitchKey(); });
window.addEventListener("blur", releaseSwitchKey);
// Browsers may suspend sound until the player touches the page, or after the computer sleeps.
for (const event of ["pointerdown", "keydown"]) {
  window.addEventListener(event, () => { if (state.audioContext && state.audioContext.state !== "running") state.audioContext.resume().catch(() => {}); });
}
// A hidden page stops tracking, so nothing would ever let go of a held note.
document.addEventListener("visibilitychange", () => { if (document.hidden) restHands(); });
new ResizeObserver(resizeCanvas).observe(playfield);
watchDevices();

connectSmooth(resizeCanvas);
resizeCanvas();
refreshPresetSelect();
updateTempoUI();
updateScaleUI();
updateSensitivityUI();
updateToneUI();
updateRecordingUI();
setEasyPlay(state.assist, false);
setExtras(state.extras);
updateDeck();
updateAcademyLaunchCopy();
startLaunchPreview();
// Load tracking while the player is still reading, so the first gesture works right away. A failure here is retried and reported on start.
window.setTimeout(async () => {
  await Promise.race([prepareStage(), new Promise((resolve) => { window.setTimeout(resolve, 3000); })]);
  loadHandTracker().catch(() => {});
}, 400);
