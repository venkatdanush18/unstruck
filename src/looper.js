// Recording, loop playback and metronome. Everything is scheduled ahead on the audio clock,
// so timing does not drift when the page is busy drawing or tracking hands.
import { playNote, setEchoTempo } from "./audio.js";
import { beatLights, loopButton, loopLabel, metronomeButton, recordButton, recordLabel, tempoCopy } from "./dom.js";
import { state } from "./state.js";
import { nextLoopNotes, takeLength } from "./timing.js";
import { showHint } from "./ui.js";

const audioTime = () => state.audioContext?.currentTime ?? 0;
const secondsPerBeat = () => 60 / state.tempo;

export function updateRecordingUI() {
  recordButton.classList.toggle("is-recording", state.recording);
  recordButton.setAttribute("aria-pressed", String(state.recording));
  recordLabel.textContent = state.recording ? "Stop" : "Record";
  loopButton.classList.toggle("is-playing", state.loopPlaying);
  loopButton.setAttribute("aria-pressed", String(state.loopPlaying));
  loopButton.disabled = state.recordedNotes.length === 0 && !state.loopPlaying;
  loopLabel.textContent = state.loopPlaying ? "Stop loop" : "Loop";
}

export function startRecording() {
  if (!state.musicActive || !state.audioContext) {
    showHint("AIR STRINGS IS PAUSED · PRESS P FIRST", "⌁", 1600);
    return;
  }
  stopLoop();
  state.recordedNotes = [];
  state.recordedLength = 0;
  state.recording = true;
  const now = audioTime();
  // With the metronome on, a take starts on the nearest beat so that its loop stays in time.
  state.recordStartedAt = state.metroEnabled && state.metroNextAt - now > secondsPerBeat() / 2 ? state.metroNextAt - secondsPerBeat() : state.metroEnabled ? state.metroNextAt : now;
  updateRecordingUI();
  showHint(state.metroEnabled ? "RECORDING · THE LOOP WILL FIT WHOLE BARS" : "RECORDING YOUR NOTES", "●", 0);
}

export function stopRecording() {
  if (!state.recording) return;
  state.recording = false;
  const lastNoteAt = state.recordedNotes.at(-1)?.at ?? 0;
  const elapsed = (audioTime() - state.recordStartedAt) * 1000;
  state.recordedLength = state.recordedNotes.length ? takeLength(elapsed, lastNoteAt, state.metroEnabled ? secondsPerBeat() * 4000 : 0) : 0;
  updateRecordingUI();
  showHint(state.recordedNotes.length ? `TAKE READY · ${state.recordedNotes.length} NOTES` : "NO NOTES CAPTURED YET", "⌁", 1900);
}

export function stopLoop() {
  state.loopPlaying = false;
  state.loopPosition = null;
  updateScheduler();
  updateRecordingUI();
}

export function toggleLoop() {
  if (state.loopPlaying) {
    stopLoop();
    showHint("LOOP STOPPED", "Ⅱ", 1200);
    return;
  }
  if (state.recording) stopRecording();
  if (!state.recordedNotes.length) {
    showHint("RECORD A FEW NOTES FIRST", "●", 1500);
    return;
  }
  state.loopPlaying = true;
  state.loopPosition = { cycleStart: state.metroEnabled ? state.metroNextAt : audioTime() + 0.05, index: 0 };
  updateRecordingUI();
  updateScheduler();
  showHint("LOOP PLAYING", "↻", 1400);
}

// How far the loop has played, 0 to 1.
export function loopShare() {
  if (!state.loopPlaying || !state.loopPosition || !state.recordedLength) return 0;
  const share = (audioTime() - state.loopPosition.cycleStart) * 1000 / state.recordedLength;
  return share - Math.floor(share);
}

export function clearRecordedTake() {
  stopLoop();
  state.recording = false;
  state.recordedNotes = [];
  state.recordedLength = 0;
  updateRecordingUI();
  showHint("RECORDED LOOP CLEARED", "⌫", 1300);
}

export function updateTempoUI() {
  tempoCopy.textContent = `${state.tempo} BPM`;
  metronomeButton.classList.toggle("is-active", state.metroEnabled);
  metronomeButton.setAttribute("aria-pressed", String(state.metroEnabled));
}

function metronomeTick(beat, at) {
  const oscillator = state.audioContext.createOscillator();
  const envelope = state.audioContext.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = beat % 4 === 0 ? 1120 : 780;
  envelope.gain.setValueAtTime(0.0001, at);
  envelope.gain.exponentialRampToValueAtTime(0.17, at + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
  oscillator.connect(envelope).connect(state.masterGain);
  oscillator.start(at);
  oscillator.stop(at + 0.06);
  window.setTimeout(() => {
    const light = beatLights[beat % 4];
    light.classList.add("is-beat");
    window.setTimeout(() => light.classList.remove("is-beat"), 130);
  }, Math.max(0, (at - audioTime()) * 1000));
}

function runScheduler() {
  if (!state.audioContext || !state.masterGain) return;
  const now = audioTime();
  // A hidden tab only wakes about once a second, so it has to plan further ahead.
  const until = now + (document.hidden ? 1.6 : 0.12);
  if (state.metroEnabled) {
    while (state.metroNextAt < now - 0.03) {
      state.metroNextAt += secondsPerBeat();
      state.metroBeat += 1;
    }
    while (state.metroNextAt < until) {
      metronomeTick(state.metroBeat, Math.max(now, state.metroNextAt));
      state.metroNextAt += secondsPerBeat();
      state.metroBeat += 1;
    }
  }
  if (state.loopPlaying) {
    const { due, position } = nextLoopNotes(state.recordedNotes, state.recordedLength, state.loopPosition, now, until);
    state.loopPosition = position;
    due.forEach(({ note, at }) => playNote(note.frequency, note.voice, true, note.velocity ?? 1, note.sampleKey, at, note.options));
  }
}

function updateScheduler() {
  const needed = state.metroEnabled || state.loopPlaying;
  if (needed && !state.schedulerTimer) state.schedulerTimer = window.setInterval(runScheduler, 25);
  if (!needed && state.schedulerTimer) {
    window.clearInterval(state.schedulerTimer);
    state.schedulerTimer = null;
  }
  if (needed) runScheduler();
}

export function setMetronome(enabled) {
  state.metroEnabled = enabled && Boolean(state.audioContext);
  if (state.metroEnabled) {
    state.metroBeat = 0;
    state.metroNextAt = audioTime() + 0.03;
  }
  updateScheduler();
  updateTempoUI();
}

export function setTempo(value) {
  state.tempo = Math.max(40, Math.min(220, Math.round(value / 2) * 2));
  setEchoTempo(state.tempo);
  updateTempoUI();
}
