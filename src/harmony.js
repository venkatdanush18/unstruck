// Chords and scales for Easy play. Pure functions, tested in tests/harmony.test.mjs. Notes are MIDI numbers.
import { pitchNames } from "./state.js";

const pitchClass = (midi) => (midi % 12 + 12) % 12;
const naturalMinor = [0, 2, 3, 5, 7, 8, 10];

// Chords need seven notes. Pentatonic and blues scales borrow the rest from the minor key they sit in; Free uses A minor.
function chordScale(notes) {
  if (!notes) return naturalMinor.map((step) => (9 + step) % 12);
  if (notes.length === 7) return notes;
  // A short scale with a high third and no low one, such as raga Bhupali, sits in a major key.
  const major = notes.includes((notes[0] + 4) % 12) && !notes.includes((notes[0] + 3) % 12);
  return (major ? [0, 2, 4, 5, 7, 9, 11] : naturalMinor).map((step) => (notes[0] + step) % 12);
}

// The seven chords of a key, first the home chord. The neck is divided into one zone for each.
export function chordsInKey(notes) {
  const scale = chordScale(notes);
  return scale.map((root, degree) => {
    const pitches = [root, scale[(degree + 2) % 7], scale[(degree + 4) % 7]];
    const [third, fifth] = pitches.slice(1).map((pitch) => pitchClass(pitch - root));
    const quality = fifth === 6 ? "dim" : fifth === 8 ? "aug" : third === 3 ? "m" : "";
    return { degree, root, pitches, name: pitchNames[root] + quality };
  });
}

export const chordZoneCount = 7;
// The part of the string length, measured from the nut, that the chord zones share.
export const chordZoneSpan = [0.02, 0.58];

// Which zone a hand is in. It has to move a quarter of a zone past the border before the chord changes, so chords never flicker.
export function chordZoneAt(position, current = null, count = chordZoneCount) {
  const [from, to] = chordZoneSpan;
  const zone = (position - from) / (to - from) * count;
  if (current !== null && zone > current - 0.25 && zone < current + 1.25) return current;
  return Math.max(0, Math.min(count - 1, Math.floor(zone)));
}

const openStrings = [40, 45, 50, 55, 59, 64];

// An open-position guitar chord: the lowest chord note on each string within four frets. Strings below the root stay silent.
export function guitarVoicing({ root, pitches }) {
  let reachedRoot = false;
  return openStrings.map((open) => {
    for (let fret = 0; fret <= 4; fret += 1) {
      const pitch = pitchClass(open + fret);
      if (!pitches.includes(pitch) || (!reachedRoot && pitch !== root)) continue;
      reachedRoot = true;
      return open + fret;
    }
    return null;
  });
}

const lowestWithPitch = (from, pitch) => from + pitchClass(pitch - from);

// Root, fifth and octave on the three thick strings.
export function powerVoicing({ root }) {
  const low = lowestWithPitch(40, root);
  return [low, low + 7, low + 12, null, null, null];
}

// One chord tone per string, rising, so a sweep plays a solo run.
export function leadVoicing({ root, pitches }) {
  const start = lowestWithPitch(52, root);
  return Array.from({ length: 6 }, (_, index) => start + pitchClass(pitches[index % 3] - root) + 12 * Math.floor(index / 3));
}

// Root on the two thick strings, its octave on the two thin ones.
export function bassVoicing({ root }) {
  const low = lowestWithPitch(28, root);
  return [low, low, low + 12, low + 12];
}

export const inScale = (midi, notes) => !notes || notes.includes(pitchClass(midi));

// The nearest key of a keyboard that belongs to the scale.
export function snapKey(index, lowestMidi, notes, keyCount) {
  for (let distance = 0; distance < 3; distance += 1) {
    for (const candidate of [index - distance, index + distance]) {
      if (candidate >= 0 && candidate < keyCount && inScale(lowestMidi + candidate, notes)) return candidate;
    }
  }
  return index;
}

// A triad on a keyboard, built upward from the played key in steps of the scale.
export function triadFrom(index, lowestMidi, notes, keyCount) {
  const scale = chordScale(notes);
  const keys = [index];
  for (let candidate = index + 1, steps = 0; candidate < keyCount && keys.length < 3; candidate += 1) {
    if (!scale.includes(pitchClass(lowestMidi + candidate))) continue;
    steps += 1;
    if (steps % 2 === 0) keys.push(candidate);
  }
  return keys;
}

export const frequencyOf = (midi) => 440 * 2 ** ((midi - 69) / 12);
