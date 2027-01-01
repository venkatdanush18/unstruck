import assert from "node:assert/strict";
import test from "node:test";
import { Pulse, reachKey, stickLift, strumPlace } from "../src/band/playing.js";

test("a stick touches the drum on the note, and is up before it", () => {
  assert.ok(stickLift(999.9, 400, 1000) < 0.01);
  assert.equal(stickLift(1000, 400, 1000), 0);
  assert.ok(stickLift(840, 400, 1000) > 0.7);
  assert.ok(stickLift(1000, 1000, null) < 0.01);
  for (let now = 400; now < 999; now += 1) assert.ok(Math.abs(stickLift(now + 1, 400, 1000) - stickLift(now, 400, 1000)) < 0.03, `no jump at ${now}`);
});

test("a strum crosses the strings on the note", () => {
  const next = { at: 1000, down: true };
  assert.ok(Math.abs(strumPlace(999.9, 400, next, true)) < 0.01);
  assert.ok(Math.abs(strumPlace(400, 400, next, true)) < 0.01);
  assert.ok(strumPlace(900, 400, next, true) > 0.9, "a down strum starts above the strings");
  for (let now = 400; now < 999; now += 1) assert.ok(Math.abs(strumPlace(now + 1, 400, next, true) - strumPlace(now, 400, next, true)) < 0.05, `no jump at ${now}`);
});

test("a hand on the keys stays where it is while its fingers reach", () => {
  const first = reachKey(null, 60, true);
  const second = reachKey(first.hand, 62, true);
  assert.equal(second.hand, first.hand);
  assert.equal(second.finger, first.finger + 1);
  assert.notEqual(reachKey(first.hand, 72, true).hand, first.hand);
});

test("the pulse follows the backbeat", () => {
  const pulse = new Pulse();
  pulse.snare(1000);
  pulse.snare(2000);
  assert.equal(pulse.period, 500);
  assert.ok(Math.abs(pulse.phase(2250) - 0.5) < 1e-9);
});

test("beats go on counting when the pulse is found again", () => {
  const pulse = new Pulse(500);
  pulse.mark(1000);
  const before = pulse.beats(1990);
  pulse.mark(2010);
  assert.ok(Math.abs(pulse.beats(2010) - before) < 0.1);
  assert.equal(pulse.phase(2010), 0);
});
