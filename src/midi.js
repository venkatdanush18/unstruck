// Web MIDI output, with a device picker and hot-plugging.
import { clearAlert, setAlert } from "./alerts.js";
import { midiButton, midiSelect } from "./dom.js";
import { midiNotesFor } from "./music.js";
import { readPreference, savePreference } from "./preferences.js";
import { state } from "./state.js";
import { showHint } from "./ui.js";
import { sentence } from "./words.js";

const deviceKey = "resonance-midi-output";

export function sendMidiNote(frequency, velocity = 1, voice = "guitar", sampleKey = null, when = 0, seconds = null) {
  if (!state.midiEnabled || !state.midiOutput) return;
  const strength = Math.max(1, Math.min(127, Math.round(velocity * 88)));
  const duration = seconds ? seconds * 1000 : ["drums", "dholak", "tabla"].includes(voice) ? 180 : voice === "piano" ? 900 : 580;
  const channel = ["drums", "dholak", "tabla"].includes(voice) ? 9 : 0;
  const start = performance.now() + Math.max(0, when - (state.audioContext?.currentTime ?? 0)) * 1000;
  try {
    // The note-off is queued with the note-on, so a busy page can never leave a note hanging.
    midiNotesFor(frequency, voice, sampleKey).forEach((note) => {
      state.midiOutput.send([0x90 | channel, note, strength], start);
      state.midiOutput.send([0x80 | channel, note, 0], start + duration);
    });
  } catch (error) { loseMidi(error); }
}

function loseMidi(error) {
  console.warn("MIDI output stopped responding.", error);
  disableMidi("MIDI OFFLINE");
  setAlert("midi", "The MIDI device stopped responding.", "Reconnect", toggleMidiOutput);
}

// For notes that last as long as a hand holds them.
function sendHeld(status, frequency, strength) {
  if (!state.midiOutput) return;
  try { midiNotesFor(frequency, "synth").forEach((note) => state.midiOutput.send([status, note, strength])); }
  catch (error) { loseMidi(error); }
}
export const midiNoteOn = (frequency, velocity) => { if (state.midiEnabled) sendHeld(0x90, frequency, Math.round(velocity * 88)); };
// Sent even just after MIDI was switched off, so a held note cannot get stuck on the device.
export const midiNoteOff = (frequency) => sendHeld(0x80, frequency, 0);

// "All sound off" and "all notes off" on every channel.
export function allMidiOff() {
  if (!state.midiEnabled || !state.midiOutput) return;
  try { for (let channel = 0; channel < 16; channel += 1) for (const kind of [120, 123]) state.midiOutput.send([0xb0 | channel, kind, 0]); }
  catch (error) { loseMidi(error); }
}

export function updateMidiUI(label) {
  midiButton.textContent = sentence(label || (state.midiEnabled ? "MIDI ON" : "MIDI OUT"));
  midiButton.classList.toggle("is-active", state.midiEnabled);
  midiButton.setAttribute("aria-pressed", String(state.midiEnabled));
}

function disableMidi(label) {
  state.midiEnabled = false;
  updateMidiUI(label);
}

function connectOutput(announce = true) {
  const outputs = [...state.midiAccess.outputs.values()].filter((output) => output.state !== "disconnected");
  const wanted = readPreference(deviceKey);
  midiSelect.replaceChildren(new Option("First device", ""), ...outputs.map((output) => new Option(output.name || "MIDI device", output.id)));
  state.midiOutput = outputs.find((output) => output.id === wanted) || outputs[0] || null;
  midiSelect.value = outputs.some((output) => output.id === wanted) ? wanted : "";
  if (!state.midiOutput) return false;
  clearAlert("midi");
  state.midiEnabled = true;
  updateMidiUI(`${state.midiOutput.name || "MIDI"} ON`);
  if (announce) showHint(`MIDI OUTPUT · ${state.midiOutput.name || "CONNECTED"}`, "♬", 1800);
  return true;
}

export function chooseMidiOutput(id) {
  savePreference(deviceKey, id);
  if (state.midiEnabled) connectOutput();
}

export async function toggleMidiOutput() {
  if (state.midiEnabled) {
    disableMidi("MIDI OUT");
    clearAlert("midi");
    showHint("MIDI OUTPUT DISCONNECTED", "⌁", 1400);
    return;
  }
  if (!navigator.requestMIDIAccess) {
    updateMidiUI("MIDI N/A");
    showHint("THIS BROWSER HAS NO MIDI · USE CHROME OR EDGE", "!", 2600);
    return;
  }
  try {
    if (!state.midiAccess) {
      state.midiAccess = await navigator.requestMIDIAccess();
      state.midiAccess.onstatechange = () => {
        const wasOn = state.midiEnabled;
        const lost = wasOn && state.midiOutput?.state === "disconnected";
        if (lost) {
          disableMidi("MIDI LOST");
          setAlert("midi", "The MIDI device was unplugged. It reconnects when you plug it back in.");
          state.midiWaiting = true;
        } else if (state.midiWaiting && connectOutput()) state.midiWaiting = false;
        else if (wasOn) connectOutput(false);
      };
    }
    if (connectOutput()) return;
    updateMidiUI("NO MIDI DEVICE");
    state.midiWaiting = true;
    showHint("PLUG IN A MIDI DEVICE · IT CONNECTS BY ITSELF", "⌁", 2600);
  } catch (error) {
    console.warn("MIDI permission was not granted.", error);
    updateMidiUI("MIDI BLOCKED");
    showHint("MIDI IS BLOCKED · ALLOW IT IN THE ADDRESS BAR", "!", 2600);
  }
}
