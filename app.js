// Entry point: connects the page controls to the modules in src/.
import { advanceAcademy, stepAcademy, updateAcademyLaunchCopy } from "./src/academy.js";
import { beginCalibration, closeCalibration } from "./src/calibration.js";
import { chooseCamera, watchDevices } from "./src/devices.js";
import { toggleDiagnostics } from "./src/diagnostics.js";
import {
  academyBackButton, academyButton, academyNextButton, academySkipButton,
  calibrationButton, cameraSelect, diagnosticsButton, easyPlayButton, extrasButton, clearStringsButton, guidePanel,
  instrumentExitButton, launchInstrumentButtons, loopButton, metronomeButton, midiButton, midiSelect,
  launchPlayButton, playfield, quickStartButton, recordButton, scaleButton, setupImportFile, setupSaveButton,
  setupSelect, soundButton, soundButtons, startButton, swapHandsInput, toneButton, voiceButtons, voiceLockButton,
} from "./src/dom.js";
import { toggleVoiceLock } from "./src/gestures.js";
import { handleKeyDown, releaseSwitchKey, toggleAcademy, toggleCalibration } from "./src/keys.js";
import { launchInstrument, startLaunchPreview } from "./src/launch.js";
import {
  clearRecordedTake, setMetronome, setTempo, startRecording, stopRecording, toggleLoop,
  updateRecordingUI, updateTempoUI,
} from "./src/looper.js";
import { chooseMidiOutput, toggleMidiOutput } from "./src/midi.js";
import { connectLooks } from "./src/looks.js";
import { restHands } from "./src/play.js";
import { savePreference } from "./src/preferences.js";
import { closeLessons, ensureClapDetection, returnToAirStrings, startStage, switchMode } from "./src/session.js";
import { exportSetups, importSetups, loadPerformanceSetup, refreshPresetSelect, savePerformanceSetup } from "./src/setups.js";
import { state } from "./src/state.js";
import { clearAllStringsByClap } from "./src/strings.js";
import { loadHandTracker, resizeCanvas } from "./src/tracking.js";
import {
  adjustTone, chooseSound, closeGuide, connectKnobs, cycleScale, openGuide, setEasyPlay, setExtras, setSensitivity, showHint,
  toggleSound, toggleToneControls, updateDeck, updateScaleUI, updateSensitivityUI, updateToneUI,
} from "./src/ui.js";

const onClick = (target, action) => (typeof target === "string" ? document.querySelector(target) : target).addEventListener("click", action);

// Launch screen
onClick(quickStartButton, () => startStage("academy", quickStartButton, "quick"));
onClick(startButton, () => startStage("air-strings", startButton));
onClick(launchPlayButton, () => startStage(launchInstrument(), launchPlayButton));
launchInstrumentButtons.forEach((button) => onClick(button, () => startStage(button.dataset.launchInstrument, button)));

connectLooks();

// Instruments and lock
voiceButtons.forEach((button) => onClick(button, () => switchMode(button.dataset.voice)));
onClick(instrumentExitButton, returnToAirStrings);
onClick(voiceLockButton, toggleVoiceLock);

// Looper, metronome, key, sounds, MIDI
onClick(recordButton, () => state.recording ? stopRecording() : startRecording());
onClick(loopButton, toggleLoop);
onClick("#clear-take-button", clearRecordedTake);
onClick(metronomeButton, () => setMetronome(!state.metroEnabled));
onClick("#tempo-down", () => setTempo(state.tempo - 2));
onClick("#tempo-up", () => setTempo(state.tempo + 2));
onClick(scaleButton, cycleScale);
soundButtons.forEach((button, index) => onClick(button, () => chooseSound(index)));
onClick(easyPlayButton, () => setEasyPlay(!state.assist));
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
onClick("#help-button", openGuide);
onClick("#guide-close", closeGuide);
onClick(guidePanel, (event) => { if (event.target === guidePanel) closeGuide(); });
onClick(diagnosticsButton, toggleDiagnostics);
onClick(calibrationButton, toggleCalibration);
onClick("#calibration-close", closeCalibration);
onClick("#calibration-start", beginCalibration);
onClick("#calibration-default", () => {
  setSensitivity(0.36, false);
  closeCalibration();
  showHint("DEFAULT PINCH SETTING RESTORED", "⌁", 1400);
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
window.setTimeout(() => loadHandTracker().catch(() => {}), 600);
