// The sounds of sitar, tanpura and harmonium, made here from single waves. The hand drums are recordings (public/samples).
// audio.js hands over its building blocks with connectIndianSounds, so both files share one volume, room and stop button.
import { droneVoices, saOf } from "./indian.js";
import { jawari } from "./jawari.js";
import { scaleModes, state, tone } from "./state.js";

let kit = null;
export const connectIndianSounds = (parts) => { kit = parts; buffers.clear(); };
const context = () => state.audioContext;

const buffers = new Map();
const kinds = { sitar: { seconds: 3.6, depth: 1, attack: 0.001 }, tanpura: { seconds: 5.2, depth: 1.5, attack: 0.03 } };
// One recording for every third half step. Notes in between play it slightly faster or slower.
const rootOf = (midi) => Math.max(33, Math.min(84, Math.round(midi / 3) * 3));
function stringBuffer(kind, midi) {
  const root = rootOf(midi);
  const key = `${kind}:${root}`;
  if (!buffers.has(key)) {
    const { seconds, ...settings } = kinds[kind];
    const samples = jawari(440 * 2 ** ((root - 69) / 12), seconds, context().sampleRate, settings);
    const buffer = context().createBuffer(1, samples.length, context().sampleRate);
    buffer.copyToChannel(samples, 0);
    buffers.set(key, { root, buffer });
  }
  return buffers.get(key);
}

// Makes the strings before the first note, in a worker, so neither the picture nor the hands have to wait. Called when an instrument needs them.
let maker = null;
export function prepareIndianSounds() {
  if (!kit || !context() || maker) return;
  const { sampleRate } = context();
  const wanted = [...[48, 51, 54, 57, 60, 63, 66, 69, 72, 45, 42, 39, 36].map((midi) => ["sitar", midi]), ...[36, 39, 42, 45, 48, 51, 54, 57].map((midi) => ["tanpura", midi])].filter(([kind, midi]) => !buffers.has(`${kind}:${midi}`));
  if (!wanted.length) return;
  const worker = maker = new Worker(new URL("./jawari-worker.js", import.meta.url), { type: "module" });
  const finish = () => { worker.terminate(); maker = null; };
  let left = wanted.length;
  worker.onmessage = ({ data: { kind, root, samples } }) => {
    const key = `${kind}:${root}`;
    if (!buffers.has(key) && context()?.sampleRate === sampleRate) {
      const buffer = context().createBuffer(1, samples.length, sampleRate);
      buffer.copyToChannel(samples, 0);
      buffers.set(key, { root, buffer });
    }
    left -= 1;
    if (!left) finish();
  };
  // Without a worker each string is made when it is first played.
  worker.onerror = finish;
  worker.postMessage({ sampleRate, wanted: wanted.map(([kind, root]) => ({ kind, root, frequency: 440 * 2 ** ((root - 69) / 12), ...kinds[kind] })) });
}

const midiOf = (frequency) => 69 + 12 * Math.log2(frequency / 440);

function pluck(kind, frequency, at, { level, seconds, output, attack = 0, bright = 0 }) {
  const { root, buffer } = stringBuffer(kind, midiOf(frequency));
  const rate = 2 ** ((midiOf(frequency) - root) / 12);
  const source = kit.node("BufferSource", { buffer, playbackRate: rate });
  const envelope = kit.gain(0);
  const length = Math.min(seconds, buffer.duration / rate);
  envelope.gain.setValueAtTime(attack ? 0 : level, at);
  if (attack) envelope.gain.linearRampToValueAtTime(level, at + attack);
  envelope.gain.setTargetAtTime(0, at + length * 0.75, length * 0.07);
  if (bright) kit.chain(source, kit.filter("lowpass", bright), envelope, output);
  else kit.chain(source, envelope, output);
  source.start(at);
  source.stop(at + length + 0.1);
  return { source, envelope, root, endsAt: at + length };
}

// The body of the sitar: a little less boom, and the nasal ring of the gourd.
let body = null;
function sitarBody() {
  if (body?.context !== context()) body = kit.chain(kit.filter("highpass", 90), kit.filter("peaking", 1150, 1.1, 4), kit.filter("peaking", 3400, 0.9, 3), kit.filter("lowpass", 8200), kit.gain(0.5), state.masterGain);
  return body;
}

let tune = null;
export function playSitar(frequency, sound, velocity, at, duration, { string = 3 } = {}) {
  const deep = sound === "deep";
  const pitch = deep ? frequency / 2 : frequency;
  const lead = string === 3;
  if (lead && tune && tune.endsAt > at) {
    tune.envelope.gain.cancelScheduledValues(at);
    tune.envelope.gain.setTargetAtTime(0, at, 0.012);
    try { tune.source.stop(at + 0.09); } catch {}
  }
  const voice = pluck("sitar", pitch, at, { level: (lead ? 0.62 : 0.26) * velocity, seconds: duration, output: sitarBody(), bright: 1800 + 7500 * Math.min(1, velocity) });
  if (!lead) return;
  if (tone.vibrato > 0) {
    const wobble = kit.node("Oscillator", { frequency: 5.4 });
    const depth = kit.gain(0);
    depth.gain.setTargetAtTime(tone.vibrato * 0.007, at + 0.35, 0.25);
    kit.chain(wobble, depth, voice.source.playbackRate);
    wobble.start(at);
    wobble.stop(at + duration);
  }
  tune = { ...voice, deep };
  // The thin strings under the frets are never plucked. They answer the note by themselves.
  for (const [ratio, share] of [[2, 0.05], [1, 0.045]]) pluck("sitar", Math.min(pitch * ratio, 1000), at + 0.02, { level: share * velocity, seconds: duration * 1.2, output: sitarBody(), attack: 0.35 });
}

// Meend: the ringing note slides to another one without a new pluck. Returns false when nothing rings.
export function slideSitar(frequency) {
  if (!tune || !context() || tune.endsAt < context().currentTime + 0.15) return false;
  const now = context().currentTime;
  tune.source.playbackRate.cancelScheduledValues(now);
  tune.source.playbackRate.setTargetAtTime(2 ** ((midiOf(tune.deep ? frequency / 2 : frequency) - tune.root) / 12), now, 0.035);
  return true;
}

// Metal reeds with air blown through them: every overtone is there, and two rows of reeds beat slowly against each other.
let reedWave = null;
function reed() {
  if (reedWave?.context === context()) return reedWave.wave;
  const count = 28;
  const imaginary = new Float32Array(count);
  for (let number = 1; number < count; number += 1) imaginary[number] = (number % 2 ? 1 : 0.8) / number ** 0.85 * (1 + 0.9 * Math.exp(-(((number - 5) / 2.5) ** 2)));
  reedWave = { context: context(), wave: context().createPeriodicWave(new Float32Array(count), imaginary) };
  return reedWave.wave;
}
const reedRows = { full: [[1, -3, 1], [1, 4, 0.7], [0.5, 1, 0.6]], soft: [[1, 0, 1], [1, 5, 0.35]], grand: [[1, -3, 0.9], [1, 4, 0.6], [0.5, 1, 0.7], [2, -2, 0.42]] };

// A note that sounds until its release() is called, like synthVoice in audio.js.
export function harmoniumVoice(frequency, sound, velocity, at) {
  const envelope = kit.gain(0);
  const level = 0.115 * Math.min(1.1, 0.6 + velocity * 0.4);
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.setTargetAtTime(level, at, 0.028);
  const box = kit.filter("lowpass", sound === "soft" ? 1900 : 3600, 0.6);
  // The bellows are pumped by hand, so the air is never quite even.
  const air = kit.node("Oscillator", { frequency: 0.9 + Math.random() * 0.5 });
  const depth = kit.gain(0.09 * level);
  kit.chain(air, depth, envelope.gain);
  air.start(at);
  const reeds = (reedRows[sound] ?? reedRows.full).map(([ratio, detune, share]) => {
    const row = kit.node("Oscillator", { detune: detune + (Math.random() - 0.5) * 2 });
    row.setPeriodicWave(reed());
    row.frequency.setValueAtTime(frequency * ratio, at);
    kit.chain(row, kit.gain(share), box);
    row.start(at);
    return row;
  });
  kit.chain(box, kit.filter("peaking", 1000, 0.9, 3), envelope, state.masterGain);
  return {
    release(when) {
      envelope.gain.cancelScheduledValues(when);
      envelope.gain.setTargetAtTime(0, when, 0.045);
      depth.gain.setTargetAtTime(0, when, 0.03);
      for (const part of [...reeds, air]) part.stop(when + 0.4);
    },
  };
}

// The tanpura: four open strings, plucked slowly one after another, that never stop while somebody plays.
const drone = { timer: null, playedAt: -Infinity, nextAt: 0, step: 0, output: null };
const stringEvery = 0.92;
export const droneWait = 9;

function dronePlan() {
  const now = context()?.currentTime ?? 0;
  if (!context() || now - drone.playedAt > droneWait) { window.clearInterval(drone.timer); drone.timer = null; return; }
  while (drone.nextAt < now + 0.5) {
    const sa = 48 + (saOf(scaleModes[state.activeScaleIndex].notes) + 12) % 12 - (saOf(scaleModes[state.activeScaleIndex].notes) > 6 ? 12 : 0);
    // Pa, high Sa twice, low Sa. A raga without Pa would use Ma; none of ours needs that.
    const midi = [sa - 5, sa, sa, sa - 12][drone.step % 4];
    pluck("tanpura", 440 * 2 ** ((midi - 69) / 12), Math.max(now, drone.nextAt), { level: drone.step % 4 === 3 ? 0.17 : 0.13, seconds: 5, output: drone.output, attack: 0.05 });
    drone.step += 1;
    drone.nextAt = Math.max(now, drone.nextAt) + stringEvery * (drone.step % 4 === 0 ? 1.35 : 1);
  }
}

// Called with every note of a drone instrument. Starts the tanpura, and keeps it going for a few seconds after the last note.
export function keepDrone(voice, until = 0) {
  if (!droneVoices.has(voice) || !state.drone || !context()) return;
  drone.playedAt = Math.max(drone.playedAt, context().currentTime, until);
  if (drone.timer) return;
  if (drone.output?.context !== context()) drone.output = kit.chain(kit.gain(1), state.masterGain);
  drone.output.gain.cancelScheduledValues(context().currentTime);
  drone.output.gain.setTargetAtTime(1, context().currentTime, 0.05);
  Object.assign(drone, { step: 0, nextAt: context().currentTime + 0.06 });
  drone.timer = window.setInterval(dronePlan, 120);
  dronePlan();
}

export function stopDrone() {
  window.clearInterval(drone.timer);
  Object.assign(drone, { timer: null, playedAt: -Infinity });
  if (drone.output && context()) drone.output.gain.setTargetAtTime(0, context().currentTime, 0.12);
}
export const droneRunning = () => drone.timer !== null;

// The hand drums. A tabla player tunes the small drum to Sa with a hammer before the concert; here it happens by itself.
// tune: the pitch class its recordings sound. level: how loud each stroke is next to the others. shift: in half steps.
const handDrumSet = {
  tabla: { tune: 3, tuned: ["na", "tin", "te"], shift: {}, level: { ge: 0.72, ke: 0.5, na: 0.6, tin: 0.62, te: 0.5 }, deep: 4 },
  dholak: { tune: 8, tuned: ["na"], shift: { ge: -4, ke: -5, na: 4, te: 2 }, level: { ge: 0.9, ke: 0.55, na: 0.62, te: 0.6 }, deep: 3 },
};
export function playHandDrum(voice, id, sound, velocity, at) {
  const { tune: recorded, tuned, shift, level, deep } = handDrumSet[voice];
  const sample = state.instrumentSamples.get(`${voice}:${id}`);
  const power = velocity ** 1.3;
  const away = tuned.includes(id) ? (saOf(scaleModes[state.activeScaleIndex].notes) - recorded + 18) % 12 - 6 : 0;
  const lower = sound === "deep" ? deep : 0;
  const bass = id === "ge" || id === "ke";
  if (sample) kit.playSample({ ...sample, root: 0 }, { midi: (shift[id] ?? 0) + away - lower, at, level: level[id] * power, duration: 3, output: state.masterGain, pan: bass ? -0.22 : 0.2 });
  // The heel of the hand presses the deep skin right after the stroke, and its note bends up. That bend is the voice of both drums.
  if (id === "ge") {
    const low = (voice === "dholak" ? 70 : 84) * 2 ** (-lower / 12);
    kit.drumTone(at, { from: low, to: low * 1.42, bend: voice === "dholak" ? 0.13 : 0.19, level: (sample ? 0.28 : 0.75) * power, seconds: voice === "dholak" ? 0.32 : 0.5 });
  } else if (!sample && id === "ke") kit.noiseBurst(at, { type: "bandpass", frequency: 700, Q: 1.2, level: 0.5 * power, seconds: 0.05 });
  else if (!sample && id === "te") kit.noiseBurst(at, { type: "bandpass", frequency: 1500, Q: 1.2, level: 0.5 * power, seconds: 0.05 });
  else if (!sample) [[1.78, 0.3], [2.7, id === "na" ? 0.35 : 0.1]].forEach(([ratio, share]) => kit.drumTone(at, { from: 311 * ratio * 2 ** (away / 12), to: 310 * ratio * 2 ** (away / 12), bend: 0.1, level: share * power, seconds: 0.35 }));
}
