import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyInstrumentPose, isClosedFist, isOpenPalm, isRockSign, isThumbsUp } from "../src/poses.js";
import { smoothPoint } from "../src/hands.js";
import { makeHand } from "./hand-shapes.mjs";

test("each entry pose maps to its own instrument key", () => {
  assert.equal(classifyInstrumentPose(makeHand([1, 0, 0, 0])), "one");
  assert.equal(classifyInstrumentPose(makeHand([1, 1, 0, 0])), "two");
  assert.equal(classifyInstrumentPose(makeHand([1, 1, 1, 0])), "three");
  assert.equal(classifyInstrumentPose(makeHand([1, 1, 1, 1])), "four");
  assert.equal(classifyInstrumentPose(makeHand([0, 0, 0, 0], "up")), "thumb");
  assert.equal(classifyInstrumentPose(makeHand([0, 0, 0, 0])), "fist");
});

test("rock horns and a lone middle finger do not select an instrument", () => {
  assert.equal(classifyInstrumentPose(makeHand([1, 0, 0, 1])), "none");
  assert.equal(classifyInstrumentPose(makeHand([0, 1, 0, 0])), "none");
});

test("palm, fist, thumb and rock detectors agree with the hand shape", () => {
  assert.equal(isOpenPalm(makeHand([1, 1, 1, 1], "out")), true);
  assert.equal(isOpenPalm(makeHand([1, 1, 1, 1], "tucked")), false);
  assert.equal(isOpenPalm(makeHand([1, 1, 1, 0], "out")), false);
  assert.equal(isClosedFist(makeHand([0, 0, 0, 0])), true);
  assert.equal(isThumbsUp(makeHand([0, 0, 0, 0])), false);
  assert.equal(isRockSign(makeHand([1, 0, 0, 1])), true);
  assert.equal(isRockSign(makeHand([1, 1, 1, 1])), false);
});

test("smoothing starts at the first point and follows fast moves more closely", () => {
  assert.deepEqual(smoothPoint(null, { x: 5, y: 6 }), { x: 5, y: 6 });
  const slow = smoothPoint({ x: 0, y: 0 }, { x: 1, y: 0 }).x;
  const fast = smoothPoint({ x: 0, y: 0 }, { x: 100, y: 0 }).x / 100;
  assert.ok(slow < fast && fast < 1);
});
