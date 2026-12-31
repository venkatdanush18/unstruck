// Every sound Unstruck makes: samples, synthesis, amplifiers and effects.
import { allMidiOff, midiNoteOff, midiNoteOn, sendMidiNote } from "./midi.js";
import { connectIndianSounds, harmoniumVoice, keepDrone, playSitar, playHandDrum, prepareIndianSounds, stopDrone } from "./indian-sounds.js";
import { indianVoices } from "./indian.js";
import { addToLoop } from "./timing.js";
import { sampleSources, state, tone } from "./state.js";

const context = () => state.audioContext;
const ampCurves = new Map();
const amps = new Map();
// The note sounding on each guitar string, so a new pluck on a string stops the old one, as on a real instrument.
const ringing = new Map();
const ringingCymbals = new Map();
const heldNotes = new Map();
let noise = null;
let echo = null;
// Everything that is making sound now, so that one key can stop it all.
const sounding = new Set();

function ampCurve(drive) {
  if (!ampCurves.has(drive)) {
    const curve = new Float32Array(2049);
    for (let index = 0; index < curve.length; index += 1) {
      const x = index / 1024 - 1;
      // Slightly lopsided, like a tube stage. That adds the even harmonics that make distortion sound warm.
      curve[index] = Math.tanh(drive * (x + 0.06 * x * x)) / Math.tanh(drive * 1.06);
    }
    ampCurves.set(drive, curve);
  }
  return ampCurves.get(drive);
}

const node = (type, settings = {}) => {
  const created = context()[`create${type}`]();
  if (type === "Oscillator" || type === "BufferSource") {
    sounding.add(created);
    created.addEventListener("ended", () => sounding.delete(created));
  }
  for (const [name, value] of Object.entries(settings)) {
    if (created[name] instanceof AudioParam) created[name].value = value;
    else created[name] = value;
  }
  return created;
};
const gain = (value) => node("Gain", { gain: value });
const filter = (type, frequency, Q = 0.7, boost = 0) => node("BiquadFilter", { type, frequency, Q, gain: boost });
const chain = (...nodes) => {
  nodes.reduce((from, to) => { from.connect(to); return to; });
  return nodes[0];
};

// The output: master volume, a room reverb beside it, and a limiter so loud chords never clip.
export async function startAudio() {
  const audio = new AudioContext({ latencyHint: "interactive" });
  state.audioContext = audio;
  state.masterGain = gain(tone.amp);
  state.roomGain = gain(tone.room);
  const room = node("Convolver", { buffer: createRoomImpulse() });
  const limiter = node("DynamicsCompressor", { threshold: -4, knee: 3, ratio: 20, attack: 0.002, release: 0.12 });
  state.outputMeter = node("Analyser", { fftSize: 1024, smoothingTimeConstant: 0.72 });
  chain(state.masterGain, limiter, audio.destination);
  chain(state.masterGain, room, state.roomGain, limiter);
  limiter.connect(state.outputMeter);

  noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;

  const delay = audio.createDelay(2);
  const feedback = gain(0.34);
  const damping = filter("lowpass", 2600);
  echo = { input: gain(1), delay, feedback };
  state.recordingTap = audio.createMediaStreamDestination();
  limiter.connect(state.recordingTap);
  chain(echo.input, delay, damping, state.masterGain);
  chain(damping, feedback, delay);
  setEchoTempo(state.tempo);
  connectIndianSounds({ node, gain, filter, chain, playSample, drumTone, noiseBurst });
  await Promise.race([audio.resume(), new Promise((resolve) => window.setTimeout(resolve, 400))]);
}

// Echoes land on dotted eighths, so they stay in time with the metronome.
export function setEchoTempo(tempo) { echo?.delay.delayTime.setTargetAtTime(Math.min(1.9, 45 / tempo), context().currentTime, 0.05); }

export function createRoomImpulse() {
  const { sampleRate } = context();
  const frameCount = Math.round(sampleRate * 2.2);
  const impulse = context().createBuffer(2, frameCount, sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const samples = impulse.getChannelData(channel);
    let smooth = 0;
    for (let index = 0; index < frameCount; index += 1) {
      const progress = index / frameCount;
      // High frequencies die first in a real room.
      smooth += (Math.random() * 2 - 1 - smooth) * (0.85 - progress * 0.7);
      samples[index] = smooth * (1 - progress) ** 3;
    }
  }
  return impulse;
}

// Recordings differ by up to 20 times in loudness, and some begin with silence.
// Both are measured across every channel once here, so every instrument is equally loud and starts the moment it is played.
function measureSample(root, buffer) {
  let peak = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let index = 0; index < data.length; index += 1) peak = Math.max(peak, Math.abs(data[index]));
  }
  let start = 0;
  const threshold = peak * 0.05;
  while (start < buffer.length) {
    let loud = false;
    for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
      if (Math.abs(buffer.getChannelData(ch)[start]) >= threshold) { loud = true; break; }
    }
    if (loud) break;
    start += 1;
  }
  return { root, buffer, start: Math.max(0, start / buffer.sampleRate - 0.002), level: 1 / Math.max(0.01, peak) };
}

export function loadInstrumentSamples() {
  if (state.sampleLoadPromise) return state.sampleLoadPromise;
  if (!state.audioContext) return Promise.resolve();
  state.sampleLoadPromise = Promise.all(Object.entries(sampleSources).flatMap(([voice, entries]) => entries.map(async ([root, filename]) => {
    try {
      const response = await fetch(`./public/samples/${filename}`);
      if (!response.ok) throw new Error(`Sample request failed: ${filename}`);
      state.instrumentSamples.set(`${voice}:${root}`, measureSample(root, await context().decodeAudioData(await response.arrayBuffer())));
    } catch (error) {
      console.warn("Unstruck will use its built-in sound for one unavailable sample.", error);
    }
  }))).then(() => {
    for (const voice of ["piano", "guitar", "bass"]) {
      state.instrumentSamples.set(voice, sampleSources[voice].map(([root]) => state.instrumentSamples.get(`${voice}:${root}`)).filter(Boolean));
    }
    if (indianVoices.includes(state.activeVoice)) prepareIndianSounds();
    return state.instrumentSamples;
  });
  return state.sampleLoadPromise;
}

// The recording nearest to a note. When a neighbor is almost as near, the two take turns,
// so a repeated note never sounds like the same recording twice in a row.
const turns = new Map();
function closestSample(voice, midi) {
  const samples = state.instrumentSamples.get(voice);
  if (!samples?.length) return null;
  const away = (sample) => Math.abs(sample.root - midi);
  const nearest = [...samples].sort((a, b) => away(a) - away(b));
  const usable = nearest.filter((sample) => away(sample) <= away(nearest[0]) + (voice === "piano" ? 1 : 2) && away(sample) <= 3).slice(0, 2);
  const turn = (turns.get(voice) ?? 0) + 1;
  turns.set(voice, turn);
  return usable[turn % usable.length] ?? nearest[0];
}
const about = (share) => 1 + (Math.random() * 2 - 1) * share;

// One amplifier per sound, shared by all strings. Strings distort against each other in it, which is what makes a power chord growl.
function amp(sound) {
  if (amps.has(sound)) return amps.get(sound);
  const out = state.masterGain;
  const cabinet = (top, level) => {
    const input = filter("lowpass", top, 0.8);
    const output = gain(level);
    chain(input, filter("lowpass", top * 1.25, 0.6), output);
    return { input, output };
  };
  const shaper = (drive) => node("WaveShaper", { curve: ampCurve(drive), oversample: "2x" });
  let input;
  if (sound === "clean") input = chain(filter("highpass", 75), filter("peaking", 2600, 0.8, 3), filter("lowpass", 7000), gain(0.34), out);
  else if (sound === "finger") input = chain(filter("lowpass", 2100), filter("peaking", 95, 0.9, 4), gain(0.5), out);
  else if (sound === "drive") {
    const { input: cab, output } = cabinet(3000, 0.36);
    input = chain(filter("highpass", 40), shaper(7), cab);
    chain(output, out);
  } else {
    const { drive, top, level, scoop } = { crunch: { drive: 5, top: 4600, level: 0.27, scoop: 0 }, lead: { drive: 13, top: 4300, level: 0.25, scoop: 2 }, rhythm: { drive: 26, top: 4900, level: 0.27, scoop: -6 }, solo: { drive: 20, top: 5000, level: 0.24, scoop: 3 } }[sound];
    const { input: cab, output } = cabinet(top, level);
    // Cutting the lowest notes before the distortion keeps palm mutes tight.
    input = chain(filter("highpass", sound === "crunch" ? 80 : 120), shaper(drive), filter("peaking", 700, 0.8, scoop), filter("peaking", 3100, 1, 4), cab);
    if (sound === "rhythm") {
      // The same riff twice, a few milliseconds apart, left and right: how metal records get their width.
      chain(output, node("StereoPanner", { pan: -0.75 }), out);
      chain(output, node("Delay", { delayTime: 0.013 }), node("StereoPanner", { pan: 0.75 }), out);
    } else chain(output, out);
    if (sound === "lead" || sound === "solo") chain(output, gain(0.42), echo.input);
  }
  amps.set(sound, input);
  return input;
}

function stopRinging(key, at) {
  const old = ringing.get(key);
  if (!old || old.endsAt <= at) return;
  try {
    old.envelope.gain.cancelScheduledValues(at);
    old.envelope.gain.setTargetAtTime(0, at, 0.006);
    old.source.stop(at + 0.06);
  } catch {}
}

// Live pitch bend on an actively ringing guitar/metal/bass string (semitones: -2..+2).
export function bendString(voice, index, semitones) {
  const entry = ringing.get(`${voice}-${index}`);
  if (!entry || !state.audioContext || entry.endsAt <= context().currentTime) return;
  const ratio = entry.baseRate * 2 ** (Math.max(-2, Math.min(2, semitones)) / 12);
  entry.source.playbackRate.setTargetAtTime(ratio, context().currentTime, 0.02);
}

// Stops a ringing cymbal or hi-hat immediately (hand grab/choke).
export function chokeDrum(id) {
  const entry = ringingCymbals.get(id);
  if (!entry || !state.audioContext) return false;
  const now = context().currentTime;
  if (entry.endsAt <= now) { ringingCymbals.delete(id); return false; }
  try {
    entry.envelope.gain.cancelScheduledValues(now);
    entry.envelope.gain.setTargetAtTime(0, now, 0.014);
    entry.source.stop(now + 0.09);
  } catch {}
  ringingCymbals.delete(id);
  return true;
}

function playSample(sample, { midi = sample.root, at, level, duration, output, vibrato = 0, string = null, muted = false, bright = 0, pan = 0, cymbal = null }) {
  // No player hits twice with exactly the same force, and no string is perfectly in tune.
  const rate = (typeof midi === "number" && typeof sample.root === "number" ? 2 ** ((midi - sample.root) / 12) : 1) * about(0.0014);
  level *= about(0.06);
  const available = (sample.buffer.duration - sample.start) / rate - 0.02;
  const length = Math.max(0.04, Math.min(duration, available));
  const release = Math.min(length * 0.5, 0.22);
  const source = node("BufferSource", { buffer: sample.buffer, playbackRate: rate });
  const envelope = gain(level * sample.level);
  envelope.gain.setValueAtTime(level * sample.level, at);
  if (muted) envelope.gain.setTargetAtTime(0, at + 0.03, 0.045);
  else envelope.gain.setTargetAtTime(0, at + length - release, release / 4);
  if (vibrato > 0) {
    const wobble = node("Oscillator", { frequency: 5.2 });
    const depth = gain(0);
    // Players add vibrato after the note has started, not from the first moment.
    depth.gain.setTargetAtTime(vibrato * rate, at + 0.25, 0.2);
    chain(wobble, depth, source.playbackRate);
    wobble.start(at);
    wobble.stop(at + length);
  }
  const dest = pan && typeof context().createStereoPanner === "function"
    ? chain(node("StereoPanner", { pan: Math.max(-0.85, Math.min(0.85, pan)) }), output)
    : output;
  if (muted) chain(source, filter("lowpass", 1500), envelope, dest);
  else if (bright) chain(source, filter("lowpass", bright), envelope, dest);
  else chain(source, envelope, dest);
  source.start(at, sample.start);
  source.stop(at + length + 0.02);
  if (string !== null) {
    stopRinging(string, at);
    ringing.set(string, { source, envelope, baseRate: rate, endsAt: at + length });
  }
  if (cymbal) ringingCymbals.set(cymbal, { source, envelope, endsAt: at + length });
}

function tonePart(type, frequency, at, until, output, level) {
  const oscillator = node("Oscillator", { type, frequency });
  chain(oscillator, gain(level), output);
  oscillator.start(at);
  oscillator.stop(until);
  return oscillator;
}

// A sound that fades from its level to nothing in the given time.
function fading(at, level, seconds, output, attack = 0.002) {
  const envelope = gain(0);
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(level, at + attack);
  envelope.gain.setTargetAtTime(0, at + attack, seconds / 4.5);
  envelope.connect(output);
  return envelope;
}

function noiseBurst(at, { type, frequency, Q = 0.7, level, seconds }) {
  const source = node("BufferSource", { buffer: noise });
  chain(source, filter(type, frequency, Q), fading(at, level, seconds, state.masterGain, 0.001));
  source.start(at, Math.random() * 0.5);
  source.stop(at + seconds + 0.05);
}

function drumTone(at, { from, to, bend, level, seconds, type = "sine" }) {
  const oscillator = node("Oscillator", { type });
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + bend);
  oscillator.connect(fading(at, level, seconds, state.masterGain));
  oscillator.start(at);
  oscillator.stop(at + seconds + 0.05);
}

function playDrum(id, sound, velocity, at, rim = false) {
  const power = velocity ** 1.4;
  if (sound === "electro") {
    if (id === "kick") {
      drumTone(at, { from: 170, to: 44, bend: 0.09, level: 0.95 * power, seconds: 0.75 });
      noiseBurst(at, { type: "lowpass", frequency: 2400, level: 0.2 * power, seconds: 0.02 });
    } else if (id === "snare") {
      drumTone(at, { from: rim ? 420 : 260, to: rim ? 260 : 175, bend: 0.03, level: (rim ? 0.4 : 0.3) * power, seconds: rim ? 0.08 : 0.16, type: "triangle" });
      for (const late of (rim ? [0] : [0, 0.011, 0.023])) noiseBurst(at + late, { type: "bandpass", frequency: rim ? 2900 : 1700, Q: rim ? 2.2 : 1.1, level: (rim ? 0.45 : 0.5) * power, seconds: rim ? 0.06 : late ? 0.2 : 0.02 });
    } else if (id === "tom" || id === "floor") {
      const pitch = (id === "tom" ? 190 : 110) * (rim ? 1.35 : 1);
      drumTone(at, { from: pitch * 1.7, to: pitch, bend: 0.08, level: 0.55 * power, seconds: rim ? 0.22 : 0.42 });
    } else {
      const crash = id === "cymbal";
      noiseBurst(at, { type: "highpass", frequency: crash ? 5200 : 8200, level: (crash ? 0.3 : 0.26) * power, seconds: crash ? 1.3 : 0.07 });
    }
    return;
  }
  const names = { floor: "tom", cymbal: "crash" };
  const sample = state.instrumentSamples.get(`drums:${names[id] || id}`);
  const levels = { kick: 0.62, snare: 0.5, tom: 0.44, floor: 0.5, cymbal: 0.34, hat: 0.26 };
  const pans = { hat: -0.35, snare: -0.16, tom: -0.08, floor: 0.24, cymbal: 0.42, kick: 0 };
  const midiShift = (id === "floor" ? -5 : 0) + (rim && id !== "kick" ? 3 : 0);
  if (sample) playSample({ ...sample, root: 0 }, { midi: midiShift, at, level: levels[id] * power, duration: rim ? 0.28 : 3, output: state.masterGain, pan: pans[id] || 0, cymbal: (id === "hat" || id === "cymbal") ? id : null });
  // A little body under the recordings: chest for the kick, rattle for the snare, crisp ring on rimshots.
  if (id === "kick") drumTone(at, { from: 120, to: 48, bend: 0.07, level: (sample ? 0.5 : 0.8) * power, seconds: 0.28 });
  else if (id === "snare") noiseBurst(at, { type: "highpass", frequency: rim ? 3400 : 2600, level: (rim ? 0.26 : sample ? 0.13 : 0.4) * power, seconds: rim ? 0.08 : 0.17 });
  else if (id === "floor") drumTone(at, { from: rim ? 160 : 118, to: rim ? 115 : 82, bend: 0.1, level: 0.3 * power, seconds: rim ? 0.2 : 0.4 });
  else if (!sample && id === "tom") drumTone(at, { from: 230, to: 150, bend: 0.08, level: 0.5 * power, seconds: 0.35 });
  else if (!sample) noiseBurst(at, { type: "highpass", frequency: 6500, level: 0.2 * power, seconds: id === "hat" ? 0.07 : 1.1 });
}

const brightnessToCutoff = (brightness, sound) => 280 * 2 ** (Math.max(0, Math.min(1, brightness)) * (sound === "pad" ? 3.6 : 4.7));

// A synth voice that sounds until its release() is called.
function synthVoice(frequency, sound, velocity, at, brightness) {
  const pad = sound === "pad";
  const pluck = sound === "pluck";
  const envelope = gain(0);
  const level = (pad ? 0.13 : pluck ? 0.24 : 0.17) * velocity;
  const cutoff = brightnessToCutoff(brightness, sound);
  const tint = filter("lowpass", cutoff, pluck ? 5 : pad ? 0.8 : 3.4);
  envelope.gain.setValueAtTime(0, at);
  if (pluck) {
    envelope.gain.linearRampToValueAtTime(level, at + 0.003);
    envelope.gain.setTargetAtTime(0, at + 0.01, 0.2 * tone.sustain);
    tint.frequency.setValueAtTime(Math.min(14000, cutoff * 5), at);
    tint.frequency.setTargetAtTime(cutoff * 0.6, at, 0.07);
  } else {
    envelope.gain.setTargetAtTime(level, at, pad ? 0.16 : 0.006);
    if (!pad) {
      tint.frequency.setValueAtTime(Math.min(14000, cutoff * 2.6), at);
      tint.frequency.setTargetAtTime(cutoff, at, 0.12);
    }
  }
  const parts = pad ? [["sawtooth", 1, -13], ["sawtooth", 1, 11], ["sawtooth", 1, 4], ["triangle", 0.5, 0], ["sawtooth", 2, -6]] : pluck ? [["sawtooth", 1, -5], ["square", 1, 5]] : [["sawtooth", 1, -7], ["sawtooth", 1, 7], ["square", 0.5, 0]];
  const oscillators = parts.map(([type, ratio, detune]) => {
    const oscillator = node("Oscillator", { type, detune });
    oscillator.frequency.setValueAtTime(frequency * ratio, at);
    oscillator.connect(tint);
    oscillator.start(at);
    return { oscillator, ratio };
  });
  const wobble = node("Oscillator", { frequency: 5.1 });
  const depth = gain(0);
  depth.gain.setTargetAtTime(tone.vibrato * (pad ? 9 : 20), at + 0.3, 0.25);
  wobble.connect(depth);
  oscillators.forEach(({ oscillator }) => depth.connect(oscillator.detune));
  wobble.start(at);
  chain(tint, envelope, state.masterGain);
  chain(envelope, gain(pad ? 0.3 : 0.24), echo.input);
  return {
    glide(next, bright, when) {
      oscillators.forEach(({ oscillator, ratio }) => oscillator.frequency.setTargetAtTime(next * ratio, when, pad ? 0.05 : 0.018));
      tint.frequency.setTargetAtTime(brightnessToCutoff(bright, sound), when, 0.05);
    },
    release(when) {
      const fade = pad ? 0.28 * tone.sustain : 0.07 * tone.sustain;
      envelope.gain.cancelScheduledValues(when);
      envelope.gain.setTargetAtTime(0, when, fade);
      for (const { oscillator } of [...oscillators, { oscillator: wobble }]) oscillator.stop(when + fade * 6);
    },
  };
}

function playKeys(frequency, sound, velocity, at, duration) {
  const midi = 69 + 12 * Math.log2(frequency / 440);
  const out = state.masterGain;
  if (sound === "electric") {
    // Two sine waves, one bending the other: the bell-like bark of a stage piano.
    const body = fading(at, 0.3 * velocity, duration * 1.4, out);
    const carrier = tonePart("sine", frequency, at, at + duration * 1.6, body, 1);
    tonePart("sine", frequency, at, at + duration * 1.6, fading(at, frequency * 1.9 * velocity, duration * 0.5, carrier.frequency), 1);
    tonePart("sine", frequency * 14, at, at + 0.3, fading(at, 0.035 * velocity, 0.16, out), 1);
    return;
  }
  if (sound === "organ") {
    const body = gain(0);
    body.gain.setTargetAtTime(0.13 * velocity, at, 0.006);
    body.gain.setTargetAtTime(0, at + duration * 0.7, 0.05);
    body.connect(out);
    [[0.5, 0.7], [1, 1], [1.5, 0.45], [2, 0.6], [3, 0.3], [4, 0.24]].forEach(([ratio, level]) => tonePart("sine", frequency * ratio, at, at + duration * 0.7 + 0.4, body, level));
    return;
  }
  const sample = closestSample("piano", midi);
  // Harder taps are brighter as well as louder.
  if (sample) playSample(sample, { midi, at, level: 0.42 * velocity, duration, output: chain(filter("lowpass", 2400 + 9000 * Math.min(1, velocity)), out) });
  else [1, 2, 3, 4, 5, 6].forEach((harmonic, index) => tonePart("sine", frequency * harmonic, at, at + duration, fading(at, 0.24 * velocity * [1, 0.48, 0.24, 0.12, 0.065, 0.03][index], duration / harmonic ** 0.5, out), 1));
}

function playString(frequency, voice, sound, velocity, at, duration, { string, muted, pan = 0 }) {
  const midi = 69 + 12 * Math.log2(frequency / 440);
  if (voice === "bass" && sound === "sub") {
    const body = fading(at, 0.55 * velocity, duration, state.masterGain, 0.006);
    tonePart("sine", frequency, at, at + duration, body, 1);
    tonePart("triangle", frequency * 2, at, at + duration, body, 0.22);
    return;
  }
  const output = amp(sound);
  const driven = !["clean", "finger"].includes(sound);
  const level = (driven ? 0.42 : 0.6) * velocity;
  const vibrato = tone.vibrato * (sound === "lead" || sound === "solo" ? 0.009 : 0.0015);
  const key = string === null || string === undefined ? null : `${voice}-${sound === "lead" || sound === "solo" ? "solo" : string}`;
  const sample = closestSample(voice === "bass" ? "bass" : "guitar", midi);
  if (sample) {
    // A soft pluck is dull and a hard one is bright, not only louder. Distortion evens that out by itself.
    const bright = driven ? 0 : (voice === "bass" ? 500 : 1500) + (voice === "bass" ? 2600 : 8500) * Math.min(1, velocity) ** 1.6;
    playSample(sample, { midi, at, level, duration, output, vibrato, string: key, muted, bright, pan });
    return;
  }
  playSample({ root: midi, buffer: createPluckedString(frequency, muted ? 0.3 : duration), start: 0, level: 1 }, { midi, at, level, duration, output, string: key, muted, pan });
}

// Stands in for a sample that has not loaded.
function createPluckedString(frequency, seconds) {
  const { sampleRate } = context();
  const period = Math.max(2, Math.round(sampleRate / frequency));
  const buffer = context().createBuffer(1, Math.max(period, Math.round(sampleRate * Math.min(2.2, seconds))), sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = index < period ? Math.random() * 2 - 1 : (samples[index - period] + samples[Math.max(0, index - period + 1)]) * 0.498;
  }
  return buffer;
}

const noteLength = { piano: 2.4, bass: 2.2, metal: 3.4, guitar: 3, synth: 0.6, dholak: 1, tabla: 1, sitar: 3.4, harmonium: 0.7 };

// The first take fills an empty loop. While the loop runs, new notes join it as another layer.
function keepNote(entry) {
  if (!state.loopPlaying) { state.recordedNotes.push(entry); return; }
  entry.layer = state.recordingLayer;
  const at = (context().currentTime - state.loopPosition.cycleStart) * 1000;
  state.loopPosition = addToLoop(state.recordedNotes, state.recordedLength, state.loopPosition, entry, at);
}

function remember(note) {
  state.notesPlayed += 1;
  if (!state.recording) return null;
  const entry = { at: Math.max(0, (context().currentTime - state.recordStartedAt) * 1000), ...note };
  keepNote(entry);
  return entry;
}

// Plays one note now, or at `when` on the audio clock. options: { sound, string, muted, duration (seconds), brightness }.
export function playNote(frequency, voice = state.activeVoice, loopReplay = false, velocity = 1, sampleKey = null, when = 0, options = {}) {
  if (!state.audioContext || !state.masterGain) return;
  velocity = Math.max(0.3, Math.min(1.35, velocity));
  // A string in Air Strings always sounds clean; an instrument uses the sound chosen for it.
  const sound = options.sound || (state.activeMode === voice ? state.sounds[voice] : { guitar: "clean" }[voice]) || state.sounds[voice];
  state.lastInstrumentAt = performance.now();
  if (!loopReplay) remember({ frequency, voice, velocity, sampleKey, options: { ...options, sound } });
  const at = Math.max(context().currentTime, when);
  const duration = options.duration || noteLength[voice] * tone.sustain;
  // The band in Learn stays off MIDI: only what the player plays goes out.
  if (!options.quiet) sendMidiNote(frequency, velocity, voice, sampleKey, when, options.muted ? 0.09 : options.duration);
  keepDrone(voice, at);
  if (voice === "dholak" || voice === "tabla") playHandDrum(voice, sampleKey || "na", sound, velocity, at);
  else if (voice === "sitar") playSitar(frequency, sound, velocity, at, duration, options);
  else if (voice === "harmonium") harmoniumVoice(frequency, sound, velocity, at).release(at + duration);
  else if (voice === "drums") playDrum(sampleKey || "snare", sound, velocity, at, Boolean(options.rim));
  else if (voice === "synth") synthVoice(frequency, sound, velocity, at, options.brightness ?? 0.6).release(at + duration);
  else if (voice === "piano") playKeys(frequency, sound, velocity, at, duration);
  else playString(frequency, voice, sound, velocity, at, duration, options);
}

// Short percussive fret-mute "chk" when a player intentionally plucks a string muted by Easy Play.
export function playMutedTick(velocity = 0.6) {
  if (!state.audioContext || !state.masterGain) return;
  noiseBurst(context().currentTime, { type: "bandpass", frequency: 1200, Q: 1.6, level: 0.14 * Math.max(0.3, Math.min(1, velocity)), seconds: 0.035 });
}

// Notes that last as long as a hand holds them. id names the hand.
export function holdNote(id, frequency, brightness) {
  if (!state.audioContext || !state.masterGain) return;
  const voice = state.activeMode === "harmonium" ? "harmonium" : "synth";
  const sound = state.sounds[voice];
  const make = (at) => voice === "harmonium" ? harmoniumVoice(frequency, sound, 0.9, at) : synthVoice(frequency, sound, 0.9, at, brightness);
  keepDrone(voice);
  const now = context().currentTime;
  const held = heldNotes.get(id);
  state.lastInstrumentAt = performance.now();
  if (held && held.sound === sound && (voice === "harmonium" || sound === "pluck" ? held.frequency === frequency : true)) {
    held.voice.glide?.(frequency, brightness, now);
    if (held.frequency === frequency) return;
    // A glide is a new note for a loop and for MIDI.
    finishHeld(held, now);
    held.frequency = frequency;
    held.startedAt = now;
    held.entry = remember({ frequency, voice: "synth", velocity: 0.9, sampleKey: null, options: { sound, brightness } });
    midiNoteOn(frequency, 0.9);
    return;
  }
  releaseNote(id);
  const entry = remember({ frequency, voice, velocity: 0.9, sampleKey: null, options: { sound, brightness } });
  heldNotes.set(id, { voice: make(now), sound, frequency, startedAt: now, entry });
  midiNoteOn(frequency, 0.9);
}

function finishHeld(held, now) {
  if (held.entry) held.entry.options.duration = Math.max(0.05, now - held.startedAt);
  midiNoteOff(held.frequency);
}

export function releaseNote(id) {
  const held = heldNotes.get(id);
  if (!held) return;
  const now = context().currentTime;
  finishHeld(held, now);
  held.voice.release(now);
  heldNotes.delete(id);
}

// The panic button: everything stops, echoes and room included, and playing works again half a second later.
export function silence() {
  if (!state.audioContext) return;
  releaseAllNotes();
  stopDrone();
  const now = context().currentTime;
  for (const source of sounding) { try { source.stop(now + 0.05); } catch {} }
  sounding.clear();
  ringing.clear();
  const quiet = now + echo.delay.delayTime.value + 0.1;
  for (const [part, level] of [[state.masterGain, () => tone.amp], [state.roomGain, () => tone.room], [echo.feedback, () => 0.34]]) {
    part.gain.cancelScheduledValues(now);
    part.gain.setTargetAtTime(0, now, 0.012);
    part.gain.setTargetAtTime(level(), quiet, 0.02);
  }
  allMidiOff();
}

export function releaseAllNotes() { for (const id of [...heldNotes.keys()]) releaseNote(id); }
