import assert from "node:assert/strict";
import test from "node:test";
import { clapSamples } from "../src/applause.js";
import { cleanName, clock, fileName, peaksOf, wavBytes } from "../src/recording-format.js";

test("lengths and names read well and are safe as file names", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(59.6), "1:00");
  assert.equal(clock(605), "10:05");
  assert.equal(cleanName("  My   song \n", "x"), "My song");
  assert.equal(cleanName("   ", "Guitar"), "Guitar");
  assert.equal(fileName("Guitar, 30 Dec 10:50 PM / take?"), "Guitar, 30 Dec 10 50 PM take");
  assert.equal(fileName("..."), "Unstruck");
});

test("the waveform follows the loudness", () => {
  const samples = Float32Array.from({ length: 48000 }, (_, index) => (index < 24000 ? 0.1 : 0.5) * Math.sin(index / 7));
  const peaks = peaksOf([samples], 10);
  assert.equal(peaks.length, 10);
  assert.ok(Math.abs(peaks[1] - 0.2) < 0.03 && peaks[8] > 0.95);
  assert.deepEqual(peaksOf([new Float32Array(100)], 4), [0, 0, 0, 0]);
});

test("a WAV file says what it holds and ends without a click", () => {
  const side = new Float32Array(4800).fill(0.5);
  const view = new DataView(wavBytes([side, side], 48000, 0.01));
  assert.equal(String.fromCharCode(...new Uint8Array(view.buffer, 0, 4)), "RIFF");
  assert.equal(view.byteLength, 44 + 4800 * 4);
  assert.equal(view.getUint32(24, true), 48000);
  assert.equal(view.getUint16(22, true), 2);
  assert.ok(Math.abs(view.getInt16(44, true) - 16383) < 2);
  assert.ok(Math.abs(view.getInt16(view.byteLength - 2, true)) < 80);
});

test("applause is dense, stereo, never clips and dies away", () => {
  const sides = clapSamples(16000, { seconds: 4, people: 30 });
  const energy = (samples, from, to) => samples.slice(from * 16000, to * 16000).reduce((sum, value) => sum + value * value, 0);
  for (const side of sides) {
    assert.ok(side.every((value) => Math.abs(value) <= 0.801));
    assert.ok(energy(side, 1, 2) > energy(side, 3.4, 4) * 5);
  }
  assert.notDeepEqual(sides[0].slice(8000, 8100), sides[1].slice(8000, 8100));
});
