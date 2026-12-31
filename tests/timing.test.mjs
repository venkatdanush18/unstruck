import assert from "node:assert/strict";
import test from "node:test";
import { addToLoop, nextLoopNotes, takeLength } from "../src/timing.js";

test("a free take leaves room for its last note", () => {
  assert.equal(takeLength(5000, 4000), 5450);
  assert.equal(takeLength(5000, 1000), 5000);
  assert.equal(takeLength(100, -1450), 1200);
});

test("a take made with the metronome is fitted to whole bars", () => {
  assert.equal(takeLength(4100, 3500, 2000), 4000);
  assert.equal(takeLength(3800, 3700, 2000), 4000);
  assert.equal(takeLength(300, 100, 2000), 2000);
  // A note played just after the last bar line keeps its bar.
  assert.equal(takeLength(4200, 4100, 2000), 6000);
});

test("the loop returns each note once and does not drift over many cycles", () => {
  const notes = [{ at: 0 }, { at: 500 }];
  let position = { cycleStart: 10, index: 0 };
  const times = [];
  for (let now = 10; now < 110; now += 0.025) {
    const next = nextLoopNotes(notes, 1000, position, now, now + 0.1);
    position = next.position;
    times.push(...next.due.map(({ at }) => at));
  }
  assert.ok(times.length >= 200);
  times.forEach((at, index) => assert.ok(Math.abs(at - (10 + index * 0.5)) < 1e-6));
});

test("notes missed while the tab slept are skipped, not played in a burst", () => {
  const notes = [{ at: 0 }, { at: 250 }, { at: 500 }, { at: 750 }];
  const { due } = nextLoopNotes(notes, 1000, { cycleStart: 0, index: 1 }, 30.6, 30.8);
  assert.deepEqual(due.map(({ at }) => at), [30.75]);
});

test("a new layer joins a running loop and is first heard in the next round", () => {
  const notes = [{ at: 0 }, { at: 500 }];
  let position = { cycleStart: 0, index: 0 };
  const heard = [];
  for (let step = 0; step < 100; step += 1) {
    const now = step * 0.025;
    const next = nextLoopNotes(notes, 1000, position, now, now + 0.1);
    position = next.position;
    heard.push(...next.due.map(({ note, at }) => [note.name ?? "first", Math.round(at * 1000)]));
    // Two notes of the second layer: one in the middle, one so late that the next round is already planned.
    if (step === 10) position = addToLoop(notes, 1000, position, { name: "new" }, (now - position.cycleStart) * 1000);
    if (step === 38) position = addToLoop(notes, 1000, position, { name: "late" }, (now - position.cycleStart) * 1000);
  }
  assert.deepEqual(heard.filter(([name]) => name === "new"), [["new", 1250], ["new", 2250]]);
  assert.deepEqual(heard.filter(([name]) => name === "late"), [["late", 1950]]);
  assert.deepEqual(heard.filter(([name]) => name === "first").map(([, at]) => at), [0, 500, 1000, 1500, 2000, 2500]);
});
