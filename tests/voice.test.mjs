import assert from "node:assert/strict";
import test from "node:test";
import { createGate } from "../src/gate.js";

const rate = 48000;
let seed = 7;
const noise = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
const level = (samples, from, to) => Math.sqrt(samples.slice(from * rate, to * rate).reduce((sum, value) => sum + value * value, 0) / ((to - from) * rate));
function run(make, seconds) {
  const gate = createGate(rate);
  const input = Float32Array.from({ length: seconds * rate }, (_, index) => make(index / rate));
  const output = new Float32Array(input.length);
  for (let at = 0; at < input.length; at += 128) gate(input.subarray(at, at + 128), output.subarray(at, at + 128));
  return { input, output };
}
const voice = (time) => 0.2 * Math.sin(time * 2 * Math.PI * 190) * (0.7 + 0.3 * Math.sin(time * 31));

test("room noise between words goes away, the words stay", () => {
  const talking = (time) => (time > 2 && time < 3) || (time > 4 && time < 5);
  const { input, output } = run((time) => noise() * 0.006 + (talking(time) ? voice(time) : 0), 6);
  assert.ok(level(output, 1, 1.9) < level(input, 1, 1.9) * 0.05, "silent before speaking");
  assert.ok(level(output, 3.6, 3.9) < level(input, 3.6, 3.9) * 0.05, "silent between words");
  assert.ok(level(output, 2.1, 2.9) > level(input, 2.1, 2.9) * 0.97, "words untouched");
});

test("the first sound of a word is not cut", () => {
  const { input, output } = run((time) => noise() * 0.004 + (time > 1 ? voice(time) : 0), 2);
  assert.ok(level(output, 1.006, 1.036) > level(input, 1, 1.03) * 0.75);
});

test("a note held for twelve seconds does not fade out", () => {
  const { input, output } = run((time) => noise() * 0.004 + (time > 1 ? voice(time) * 0.5 : 0), 13);
  assert.ok(level(output, 12, 13) > level(input, 12, 13) * 0.97);
});
