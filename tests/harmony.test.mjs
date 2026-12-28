import assert from "node:assert/strict";
import test from "node:test";
import {
  bassVoicing, chordsInKey, chordZoneAt, chordZoneCount, chordZoneSpan, guitarVoicing, leadVoicing, powerVoicing, snapKey, triadFrom,
} from "../src/harmony.js";
import { scaleModes } from "../src/state.js";

const scale = (id) => scaleModes.find((mode) => mode.id === id).notes;
const chord = (id, name) => chordsInKey(scale(id)).find((candidate) => candidate.name === name);

test("each key has its seven usual chords", () => {
  assert.deepEqual(chordsInKey(scale("cmajor")).map(({ name }) => name), ["C", "Dm", "Em", "F", "G", "Am", "Bdim"]);
  assert.deepEqual(chordsInKey(scale("aminor")).map(({ name }) => name), ["Am", "Bdim", "C", "Dm", "Em", "F", "G"]);
  for (const mode of scaleModes) assert.equal(chordsInKey(mode.notes).length, chordZoneCount);
});

test("open guitar chords use the shapes players know", () => {
  assert.deepEqual(guitarVoicing(chord("cmajor", "Em")), [40, 47, 52, 55, 59, 64]);
  assert.deepEqual(guitarVoicing(chord("cmajor", "G")), [43, 47, 50, 55, 59, 67]);
  assert.deepEqual(guitarVoicing(chord("cmajor", "Am")), [null, 45, 52, 57, 60, 64]);
  assert.deepEqual(guitarVoicing(chord("cmajor", "C")), [null, 48, 52, 55, 60, 64]);
});

test("every voicing contains only notes of its chord, on every key", () => {
  for (const mode of scaleModes) for (const item of chordsInKey(mode.notes)) {
    for (const midi of [...guitarVoicing(item), ...leadVoicing(item), ...bassVoicing(item)].filter((note) => note !== null)) assert.ok(item.pitches.includes(midi % 12));
    const [root, fifth, octave] = powerVoicing(item);
    assert.deepEqual([root % 12, fifth - root, octave - root], [item.root, 7, 12]);
  }
});

test("a hand resting on the border between two chords does not make them flicker", () => {
  const [from, to] = chordZoneSpan;
  const border = from + (to - from) / chordZoneCount * 3;
  assert.equal(chordZoneAt(border + 0.004, 2), 2);
  assert.equal(chordZoneAt(border - 0.004, 3), 3);
  assert.equal(chordZoneAt(border + 0.004), 3);
  assert.equal(chordZoneAt(-1), 0);
  assert.equal(chordZoneAt(2), chordZoneCount - 1);
});

test("Easy play moves a finger to the nearest key of the scale", () => {
  assert.equal(snapKey(1, 48, scale("cmajor"), 25), 0);
  assert.equal(snapKey(4, 48, scale("cmajor"), 25), 4);
  assert.equal(snapKey(1, 48, null, 25), 1);
});

test("a whole-hand tap plays a chord of the key", () => {
  assert.deepEqual(triadFrom(0, 48, scale("cmajor"), 36), [0, 4, 7]);
  assert.deepEqual(triadFrom(2, 48, scale("cmajor"), 36), [2, 5, 9]);
  assert.ok(triadFrom(34, 48, scale("cmajor"), 36).every((index) => index < 36));
});
