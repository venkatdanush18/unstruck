import assert from "node:assert/strict";
import test from "node:test";
import { cleanFit, createFit, fingerDrums, fingerStrings, newFingers, readFingers } from "../src/fingers.js";

const tips = [[-90, -10], [-40, -95], [-10, -105], [20, -95], [50, -75]];
const hand = (moved = {}, at = [600, 400]) => ({
  palm: { x: at[0], y: at[1] }, wrist: { x: at[0], y: at[1] + 80 }, palmSpan: 75, closedFist: false,
  fingertips: tips.map(([x, y], finger) => ({ x: at[0] + x + (moved[finger]?.[0] ?? 0), y: at[1] + y + (moved[finger]?.[1] ?? 0) })),
});
// Runs a movement at 30 pictures a second. frames: a function from picture number to a hand.
function play(count, frames, step = 33) {
  const memory = newFingers();
  const heard = [];
  for (let index = 0; index < count; index += 1) {
    const { played, together } = readFingers(memory, frames(index), 1000 + index * step);
    if (played.length) heard.push({ at: index, fingers: played.map(({ finger }) => finger), together });
  }
  return heard;
}
const tap = (index, start) => index < start ? 0 : [0.5, 1, 1, 0.4, 0][index - start] ?? 0;

test("each finger plays by itself, once per tap", () => {
  for (const finger of [0, 1, 2, 3, 4]) {
    const way = finger ? [0, 48] : [48, 0];
    const heard = play(40, (index) => { const much = tap(index, 10) + tap(index, 22); return hand({ [finger]: way.map((value) => value * much) }); });
    assert.deepEqual(heard.map(({ fingers }) => fingers), [[finger], [finger]]);
  }
});

test("neighbors that move along a little stay silent", () => {
  const heard = play(25, (index) => { const much = tap(index, 10); return hand({ 1: [0, 14 * much], 2: [0, 50 * much], 3: [0, 22 * much] }); });
  assert.deepEqual(heard.map(({ fingers }) => fingers), [[2]]);
});

test("two fingers can pluck together, and all four count as the whole hand", () => {
  assert.deepEqual(play(25, (index) => { const much = tap(index, 10); return hand({ 0: [45 * much, 0], 2: [0, 48 * much] }); }).map(({ fingers }) => fingers), [[0, 2]]);
  assert.equal(play(25, (index) => { const much = tap(index, 10); return hand(Object.fromEntries([1, 2, 3, 4].map((finger) => [finger, [0, 48 * much]]))); })[0].together, true);
});

test("a hand that moves, trembles or rests plays no finger", () => {
  assert.equal(play(60, (index) => hand({}, [600, 400 + 160 * Math.sin(index / 3)])).length, 0);
  let seed = 3;
  const shake = () => { seed = seed * 16807 % 2147483647; return (seed / 2147483647 - 0.5) * 12; };
  assert.equal(play(300, () => hand(Object.fromEntries([0, 1, 2, 3, 4].map((finger) => [finger, [shake(), shake()]])))).length, 0);
});

test("a slowly sinking finger is silent and can still play from there", () => {
  const heard = play(90, (index) => hand({ 1: [0, Math.min(30, index * 0.6) + 45 * tap(index, 75)] }));
  assert.deepEqual(heard.map(({ at }) => at >= 75), [true]);
});

test("fingers have the strings of a guitarist", () => {
  assert.deepEqual(fingerStrings([1, 1, 1, 1, 1, 1]), [0, 3, 4, 5, null]);
  assert.deepEqual(fingerStrings([null, 1, 1, 1, 1, 1]), [1, 3, 4, 5, null]);
  assert.deepEqual(fingerStrings([null, null, 1, 1, 1, null]), [2, 3, 4, null, null]);
  assert.deepEqual(fingerStrings([1, 1, 1, 1]), [0, 1, 2, 3, null]);
  assert.deepEqual(fingerStrings([1, 1, 1, 1, 1, 1], 1), [1, 3, 4, 5, null]);
  assert.deepEqual([...new Set([...fingerDrums.left, ...fingerDrums.right])].sort(), ["cymbal", "floor", "hat", "kick", "snare", "tom"]);
});

test("the fit learns gentle taps, and then they play", () => {
  const gentle = (finger, much) => hand({ [finger]: finger ? [0, 17 * much] : [17 * much, 0] });
  const learned = createFit();
  let now = 1000;
  for (const finger of [0, 1, 2, 3, 4]) {
    let count = 0;
    for (let index = 0; index < 60; index += 1) count = learned.add(finger, gentle(finger, tap(index % 15, 6)), now += 33);
    assert.ok(count >= 3, `finger ${finger}: ${count}`);
  }
  const fit = learned.fit();
  assert.ok(fit.every((value) => value >= 0.65 && value < 1), String(fit));
  const run = (own) => { const memory = newFingers(); let heard = 0; for (let index = 0; index < 30; index += 1) heard += readFingers(memory, gentle(2, tap(index, 12)), 1000 + index * 33, own).played.length; return heard; };
  assert.equal(run([1, 1, 1, 1, 1]), 0);
  assert.equal(run(fit), 1);
});

test("a broken saved fit is replaced", () => {
  for (const bad of [null, "x", [1, 2], [1, 1, NaN, 1, 1]]) assert.deepEqual(cleanFit(bad), [1, 1, 1, 1, 1]);
  assert.deepEqual(cleanFit([0, 9, 1, 1, 1]), [0.65, 1.5, 1, 1, 1]);
});
