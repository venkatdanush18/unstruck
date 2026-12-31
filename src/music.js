// Pitch, scale and fret maths.
import { pitchNames, scaleModes, state } from "./state.js";

export function getPitch(length, degree = 0) {
  const rawHz = Math.max(82.41, Math.min(880, 440 * (0.28 / Math.max(0.09, length))));
  const rawMidi = Math.round(69 + 12 * Math.log2(rawHz / 440));
  const scale = scaleModes[state.activeScaleIndex];
  let midi = rawMidi;
  if (scale.notes) {
    let nearest = rawMidi;
    let nearestDistance = Infinity;
    for (let candidate = rawMidi - 12; candidate <= rawMidi + 12; candidate += 1) {
      const pitchClass = (candidate % 12 + 12) % 12;
      if (scale.notes.includes(pitchClass) && Math.abs(candidate - rawMidi) < nearestDistance) {
        nearest = candidate;
        nearestDistance = Math.abs(candidate - rawMidi);
      }
    }
    midi = nearest;
  }
  if (scale.notes) {
    for (let step = 0; step < degree; step += 1) {
      let candidate = midi + 1;
      while (!scale.notes.includes((candidate % 12 + 12) % 12)) candidate += 1;
      midi = candidate;
    }
  } else {
    const freeIntervals = [0, 2, 4, 7, 9];
    midi += freeIntervals[degree] || degree * 2;
  }
  const hz = scale.notes || degree > 0 ? 440 * 2 ** ((midi - 69) / 12) : rawHz;
  return { hz, label: `${pitchNames[(midi % 12 + 12) % 12]}${Math.floor(midi / 12) - 1}` };
}

export function fretForPosition(position) {
  const clamped = Math.max(0, Math.min(0.67, position));
  if (clamped < 0.025) return 0;
  return Math.max(0, Math.min(17, Math.round(-12 * Math.log2(1 - clamped))));
}

export function guitarNoteName(frequency) {
  const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
  return `${pitchNames[(midi % 12 + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

// The MIDI note numbers one played note turns into. Drums use the General MIDI drum map.
export function midiNotesFor(frequency, voice = "guitar", sampleKey = null) {
  const drumNotes = { kick: 36, snare: 38, hat: 42, tom: 50, floor: 43, cymbal: 49 };
  // General MIDI has no tabla. Congas and bongos are the closest.
  const tablaNotes = { ge: 64, ke: 61, na: 60, tin: 63, te: 62 };
  if (["dholak", "tabla"].includes(voice)) return [tablaNotes[sampleKey] ?? 60];
  return voice === "drums"
    ? [drumNotes[sampleKey] || Math.max(35, Math.min(81, Math.round(69 + 12 * Math.log2(frequency / 440))))]
    : [Math.max(0, Math.min(127, Math.round(69 + 12 * Math.log2(frequency / 440))))];
}
