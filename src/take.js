// Keeps the sound of everything recorded with Record. A take is saved the moment Done is pressed.
// When more is played over its loop, the longer version replaces it once the loop stops.
import { cleanName, peaksOf } from "./recording-format.js";
import { saveRecording } from "./recordings-store.js";
import { state, voiceNames } from "./state.js";
import { useVoice, voiceHeardSince } from "./voice.js";
import { showHint } from "./ui.js";
import { sentence } from "./words.js";

let take = null;
let saving = Promise.resolve();
export const savesDone = () => saving;

const when = (time) => new Date(time).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const takeName = (time = Date.now()) => `${sentence(voiceNames[state.activeMode] ?? "AIR STRINGS")}, ${when(time)}`;
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export async function decode(file) {
  return new OfflineAudioContext(2, 1, 48000).decodeAudioData(await file.arrayBuffer());
}

export function beginTake() {
  take?.recorder.stop();
  take?.quiet();
  take = null;
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg"].find((name) => window.MediaRecorder?.isTypeSupported(name));
  if (!type || !state.recordingTap) return;
  const recorder = new MediaRecorder(state.recordingTap.stream, { mimeType: type, audioBitsPerSecond: 192000 });
  const made = { id: newId(), at: Date.now(), name: takeName(), voice: state.activeMode, recorder, pieces: [], type, startedAt: performance.now(), marked: null, quiet: useVoice() };
  recorder.ondataavailable = ({ data }) => {
    if (data.size) made.pieces.push(data);
    if (made.marking) {
      made.marking = false;
      store(made, made.pieces.slice(), made.marked.seconds, made.marked.notes);
    }
  };
  recorder.start();
  take = made;
}

const notesNow = () => state.recordedNotes.map(({ at, voice, frequency, sampleKey, options }) => ({ at: Math.round(at), voice, frequency: Math.round(frequency * 10) / 10, sampleKey, string: options?.string ?? null }));

// Done was pressed: what was played until now is the recording.
export function markTake() {
  if (!take || take.marked) return;
  take.marked = { seconds: (performance.now() - take.startedAt) / 1000, notes: notesNow(), played: state.notesPlayed, at: performance.now() };
  take.marking = true;
  take.recorder.requestData();
}

// The loop stopped, or a recording ended without a single note.
export function endTake() {
  const made = take;
  take = null;
  if (!made) return;
  const longer = made.marked && (state.notesPlayed > made.marked.played || state.layers > 1 || voiceHeardSince(made.marked.at + 400));
  // The last notes still ring for a moment.
  window.setTimeout(() => {
    const seconds = (performance.now() - made.startedAt) / 1000;
    made.quiet();
    made.recorder.onstop = () => { if (longer) store(made, made.pieces, seconds, made.marked.notes); };
    if (made.recorder.state !== "inactive") made.recorder.stop();
  }, longer ? 900 : 0);
}

function store({ id, at, name, voice, type }, pieces, seconds, notes) {
  const file = new Blob(pieces, { type: type.split(";")[0] });
  const entry = { id, kind: "audio", name: cleanName(name, "Recording"), voice, at, seconds, size: file.size, peaks: [], notes };
  saving = saving.then(async () => {
    // First the sound itself. The waveform is only decoration, so it may fail.
    await saveRecording(entry, file);
    try {
      const sound = await decode(file);
      entry.seconds = sound.duration;
      entry.peaks = peaksOf([...Array(sound.numberOfChannels).keys()].map((side) => sound.getChannelData(side)));
      await saveRecording(entry, null);
    } catch (error) { console.warn("No waveform for this recording", error); }
    document.dispatchEvent(new CustomEvent("recording-saved", { detail: entry }));
  }).catch((error) => {
    console.error("Could not save the recording", error);
    showHint("RECORDING NOT SAVED · THE BROWSER STORAGE IS FULL OR BLOCKED", "!", 4200);
  });
}
