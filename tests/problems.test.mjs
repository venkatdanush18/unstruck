import assert from "node:assert/strict";
import test from "node:test";
import { lightSays, pictureIsBlack, placeSays, splitProblem } from "../src/problems.js";

const hand = (palmSpanNorm, shift = 0) => ({ palmSpanNorm, landmarks: Array.from({ length: 21 }, () => ({ x: 0.5 + shift, y: 0.5 })) });

test("the light is judged from black to good", () => {
  assert.ok(pictureIsBlack(0) && !pictureIsBlack(20));
  assert.deepEqual([null, 20, 60, 120].map((light) => lightSays(light).how), ["now", "bad", "fair", "good"]);
});

test("a hand that is too near, too far or outside is named, a good one is not", () => {
  assert.equal(placeSays([]), null);
  assert.equal(placeSays([hand(0.1)]), null);
  assert.equal(placeSays([hand(0.1), hand(0.25)]).what, "close");
  assert.equal(placeSays([hand(0.02)]).what, "far");
  assert.equal(placeSays([hand(0.1, 0.6)]).what, "edge");
});

test("every problem says what is wrong and what to do", () => {
  assert.deepEqual(splitProblem(lightSays(20).text), ["Too dark", "Turn on a lamp in front of you."]);
  for (const hands of [[hand(0.25)], [hand(0.02)], [hand(0.1, 0.6)]]) assert.ok(splitProblem(placeSays(hands).text)[1]);
  assert.deepEqual(splitProblem("Loading"), ["Loading", ""]);
});
