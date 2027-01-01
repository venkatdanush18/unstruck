import assert from "node:assert/strict";
import test from "node:test";
import { createPacer, rememberedLevel } from "../src/pace.js";

// Runs pictures of the given lengths over and over. Returns after how many milliseconds the drawing gets simpler, or null.
function run(lengths, { time = 20000, tracking = 25, pacer = createPacer(), from = 1000 } = {}) {
  let now = from;
  pacer.picture(now, tracking);
  for (let index = 0; now < from + time; index += 1) {
    now += lengths[index % lengths.length];
    if (pacer.picture(now, tracking)) return now - from;
  }
  return null;
}

test("steady pictures keep the full look", () => {
  assert.equal(run([16.7]), null);
  assert.equal(run([8.3]), null);
  assert.equal(run([...Array(59).fill(16.7), 33.3]), null, "one late picture a second is nothing");
});

test("late pictures make the drawing simpler within two and a half seconds", () => {
  assert.ok(run([33.3]) < 1300);
  assert.ok(run([16.7, 16.7, 16.7, 33.3]) < 2500);
});

test("loading and opening an instrument do not count", () => {
  assert.equal(run([1500]), null);
  const pacer = createPacer();
  pacer.rest(1000, 2500);
  assert.ok(run([33.3], { pacer }) > 2500);
});

test("slow hand tracking counts too", () => {
  assert.ok(run([16.7], { tracking: 60 }) < 5000);
  assert.equal(run([16.7], { tracking: 40 }), null);
});

test("the level is remembered for a day, then one step better is tried", () => {
  const saved = (level) => JSON.stringify({ level, at: 1000 });
  assert.equal(rememberedLevel(saved(2), 5000), 2);
  assert.equal(rememberedLevel(saved(2), 1000 + 25 * 3600 * 1000), 1);
  assert.equal(rememberedLevel(saved(9), 5000), 3);
  for (const broken of ["", "x", "{}", "null"]) assert.equal(rememberedLevel(broken, 5000), 0);
});
