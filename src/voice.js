// The player's voice in recordings and films. The microphone is open only while something is being recorded: an open microphone
// turns Bluetooth headphones into a phone line, with worse sound and more delay. The voice is never sent to the speakers, so it cannot howl.
import { readPreference, savePreference } from "./preferences.js";
import { state } from "./state.js";
import { showHint } from "./ui.js";

const key = "unstruck-record-voice";
const button = document.querySelector("#voice-button");
let wanted = readPreference(key, "1") !== "0";
let users = 0;
let open = null;
let opening = null;
let heardAt = -Infinity;

const settings = (deviceId) => ({ ...(deviceId ? { deviceId: { exact: deviceId } } : {}), echoCancellation: true, noiseSuppression: true, autoGainControl: true, voiceIsolation: true });
const wireless = /airpods|bluetooth|buds|headset|hands-free|beats|wh-|wf-/i;
const builtIn = /built-in|macbook|internal|array/i;

export const voiceHeardSince = (time) => heardAt > time;

function draw() {
  button.setAttribute("aria-pressed", String(wanted));
  button.classList.toggle("is-live", Boolean(open));
  button.title = wanted ? "Your voice is recorded too, without the background noise" : "Only the instruments are recorded";
}

async function microphone() {
  const first = await navigator.mediaDevices.getUserMedia({ audio: settings() });
  if (!wireless.test(first.getAudioTracks()[0].label)) return first;
  const better = (await navigator.mediaDevices.enumerateDevices()).find(({ kind, label }) => kind === "audioinput" && builtIn.test(label));
  if (!better) return first;
  first.getTracks().forEach((track) => track.stop());
  return navigator.mediaDevices.getUserMedia({ audio: settings(better.deviceId) });
}

async function start() {
  const audio = state.audioContext;
  let stream;
  try {
    stream = await microphone();
    await audio.audioWorklet.addModule(new URL("./voice-worklet.js", import.meta.url));
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop());
    console.warn("Recording without the voice", error);
    showHint(error?.name === "NotAllowedError" ? "MICROPHONE BLOCKED · RECORDING ONLY THE INSTRUMENTS" : "NO MICROPHONE · RECORDING ONLY THE INSTRUMENTS", "!", 3200);
    return;
  }
  // Recording may have ended while the browser was asking.
  if (!users || !wanted) { stream.getTracks().forEach((track) => track.stop()); return; }
  const parts = [
    audio.createMediaStreamSource(stream),
    new BiquadFilterNode(audio, { type: "highpass", frequency: 90 }),
    new AudioWorkletNode(audio, "voice-gate", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit", outputChannelCount: [1] }),
    new BiquadFilterNode(audio, { type: "peaking", frequency: 3200, Q: 0.8, gain: 2.5 }),
    new DynamicsCompressorNode(audio, { threshold: -22, knee: 12, ratio: 3.2, attack: 0.006, release: 0.16 }),
    new GainNode(audio, { gain: 1.5 }),
  ];
  parts.reduce((from, to) => { from.connect(to); return to; }).connect(state.recordingTap);
  const meter = new AnalyserNode(audio, { fftSize: 512 });
  parts.at(-1).connect(meter);
  const samples = new Float32Array(meter.fftSize);
  const timer = window.setInterval(() => {
    meter.getFloatTimeDomainData(samples);
    const level = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
    if (level > 0.012) heardAt = performance.now();
    button.style.setProperty("--level", Math.min(1, level * 6).toFixed(2));
  }, 60);
  open = { stream, parts, timer };
  draw();
}

function close() {
  if (!open) return;
  window.clearInterval(open.timer);
  open.stream.getTracks().forEach((track) => track.stop());
  open.parts.forEach((part) => part.disconnect());
  open = null;
  button.style.removeProperty("--level");
  draw();
}

const update = () => {
  if (users && wanted && !open) opening ??= start().finally(() => { opening = null; });
  else if (!users || !wanted) close();
};

// Every recording and film that runs keeps the microphone open. Returns the way to let go of it.
export function useVoice() {
  users += 1;
  update();
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    users -= 1;
    update();
  };
}

export function connectVoice() {
  button.addEventListener("click", () => {
    wanted = !wanted;
    savePreference(key, wanted ? "1" : "0");
    draw();
    update();
    showHint(wanted ? "YOUR VOICE IS RECORDED TOO · HEADPHONES GIVE THE CLEANEST SOUND" : "VOICE OFF · ONLY THE INSTRUMENTS ARE RECORDED", "⌁", 2600);
  });
  draw();
}
