import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { fretForPosition, getPitch, guitarNoteName, midiNotesFor } from "../src/music.js";
import { scaleModes, state } from "../src/state.js";

afterEach(() => { state.activeScaleIndex = 0; });
const midiOf = (hz) => Math.round(69 + 12 * Math.log2(hz / 440));

test("every scaled pitch stays inside the chosen scale", () => {
  scaleModes.forEach((scale, index) => {
    if (!scale.notes) return;
    state.activeScaleIndex = index;
    for (let length = 0.06; length < 1; length += 0.05) {
      for (let degree = 0; degree < 5; degree += 1) {
        assert.ok(scale.notes.includes(midiOf(getPitch(length, degree).hz) % 12), `${scale.label} ${length} ${degree}`);
      }
    }
  });
});

test("longer strings sound lower and each section sounds higher", () => {
  assert.ok(getPitch(0.6).hz < getPitch(0.2).hz);
  const notes = [0, 1, 2, 3, 4].map((degree) => getPitch(0.28, degree).hz);
  assert.deepEqual(notes, [...notes].sort((a, b) => a - b));
  assert.equal(new Set(notes).size, 5);
});

test("a reference length gives A4, and Free mode keeps the exact pitch", () => {
  assert.deepEqual(getPitch(0.28), { hz: 440, label: "A4" });
  state.activeScaleIndex = scaleModes.findIndex((scale) => scale.id === "free");
  assert.equal(getPitch(0.3).hz, 440 * (0.28 / 0.3));
});

test("fret positions follow the 12-tone spacing", () => {
  assert.equal(fretForPosition(0), 0);
  assert.equal(fretForPosition(0.5), 12);
  assert.equal(fretForPosition(1 - 2 ** (-5 / 12)), 5);
  assert.equal(fretForPosition(5), 17);
  assert.equal(guitarNoteName(82.4069), "E2");
});

test("notes map to the expected MIDI numbers", () => {
  assert.deepEqual(midiNotesFor(440, "guitar"), [69]);
  assert.deepEqual(midiNotesFor(440, "metal"), [69]);
  assert.deepEqual(midiNotesFor(78, "drums", "kick"), [36]);
  assert.deepEqual(midiNotesFor(5200, "drums", "hat"), [42]);
  assert.deepEqual(midiNotesFor(20000, "metal"), [127]);
});
