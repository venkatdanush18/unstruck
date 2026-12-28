import assert from "node:assert/strict";
import test from "node:test";
import { createOneEuro, createOneEuro2D, labelHands, smoothPoint, stepOneEuro, stepOneEuro2D } from "../src/hands.js";

const wrists = { left: { x: 100, y: 0 }, right: { x: 500, y: 0 } };
const hand = (label, x, score = 0.9) => ({ label, score, wrist: { x, y: 0 } });

test("without a body, the hand tracker's own labels are kept", () => {
  assert.deepEqual(labelHands([hand("left", 100), hand("right", 500)], null).ids, ["left", "right"]);
});

test("body wrists correct a camera whose hands are labelled the wrong way round", () => {
  const { ids, flipVotes } = labelHands([hand("right", 110), hand("left", 490)], wrists);
  assert.deepEqual(ids, ["left", "right"]);
  assert.ok(flipVotes > 0);
  // The correction is remembered while the body is out of view.
  assert.deepEqual(labelHands([hand("right", 110)], null, flipVotes).ids, ["left"]);
});

test("two hands never share a side", () => {
  assert.deepEqual(labelHands([hand("left", 0, 0.6), hand("left", 0, 0.9)], null).ids, ["right", "left"]);
  // A hand matched to a body wrist beats one that is only guessed, even with a lower score.
  assert.deepEqual(labelHands([hand("left", 110, 0.5), hand("left", 300, 0.99)], wrists).ids, ["left", "right"]);
});

const before = (id, x, doubt = 0) => ({ id, wrist: { x, y: 0 }, doubt, reach: 200 });

test("hands keep their sides when the tracker swaps its labels for a moment", () => {
  const { ids, doubts } = labelHands([hand("right", 110), hand("left", 490)], null, 0, [before("left", 100), before("right", 500)]);
  assert.deepEqual(ids, ["left", "right"]);
  assert.deepEqual(doubts, [1, 1]);
  assert.deepEqual(labelHands([hand("right", 110)], null, 0, [before("left", 100)]).ids, ["left"]);
});

test("a lasting label, a new hand and the body tracker win over the last picture", () => {
  assert.deepEqual(labelHands([hand("right", 110), hand("left", 490)], null, 0, [before("left", 100, 15), before("right", 500, 15)]).ids, ["right", "left"]);
  assert.deepEqual(labelHands([hand("right", 480)], null, 0, [before("left", 100)]).ids, ["right"]);
  assert.deepEqual(labelHands([hand("right", 490), hand("left", 110)], wrists, 0, [before("left", 480), before("right", 100)]).ids, ["right", "left"]);
});

test("the first point is used as it is", () => {
  assert.deepEqual(smoothPoint(null, { x: 5, y: 6 }), { x: 5, y: 6 });
});

test("small jitter is reduced and fast movement passes almost untouched", () => {
  const start = { x: 0, y: 0 };
  assert.ok(smoothPoint(start, { x: 2, y: 0 }, { smoothing: 1, elapsed: 16.7 }).x < 0.5);
  assert.ok(smoothPoint(start, { x: 100, y: 0 }, { smoothing: 1, elapsed: 33 }).x > 95);
});

test("smoothing feels the same at 30 and 60 camera frames per second", () => {
  const target = { x: 3, y: 0 };
  const once = smoothPoint({ x: 0, y: 0 }, target, { elapsed: 33.4 });
  const half = smoothPoint({ x: 0, y: 0 }, target, { elapsed: 16.7 });
  const twice = smoothPoint(half, target, { elapsed: 16.7 });
  assert.ok(Math.abs(once.x - twice.x) < 0.2);
});

test("One-Euro damps small jitter, follows fast motion, and resets after a tracking gap", () => {
  const f = createOneEuro(1.6, 0.045, 1.0);
  assert.equal(stepOneEuro(f, 100, 0, 0.5), 100);
  const jittered = stepOneEuro(f, 102, 16.7, 1.0);
  assert.ok(jittered - 100 < 0.6, `expected jitter damped, got ${jittered}`);
  const fast = stepOneEuro(f, 260, 33.4, 0.5);
  assert.ok(fast > 180, `expected fast response, got ${fast}`);
  assert.equal(stepOneEuro(f, 40, 400, 0.5), 40);

  const f2 = createOneEuro2D();
  assert.deepEqual(stepOneEuro2D(f2, { x: 10, y: 20 }, 0, 0.5), { x: 10, y: 20 });
  const moved = stepOneEuro2D(f2, { x: 11, y: 20 }, 16.7, 1.0);
  assert.ok(moved.x > 10 && moved.x < 10.4);
  assert.equal(moved.y, 20);
});
