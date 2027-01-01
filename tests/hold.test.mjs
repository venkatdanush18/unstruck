import assert from "node:assert/strict";
import test from "node:test";
import { createHold, holdFor } from "../src/hold.js";

// Shows the finger on `id` for a while, 30 pictures a second, and counts the presses.
function rest(hold, id, from, milliseconds) {
  let presses = 0;
  for (let now = from; now <= from + milliseconds; now += 33) if (hold.step(id, now).pressed) presses += 1;
  return presses;
}

test("a finger that rests on a button for a second presses it once", () => {
  const hold = createHold();
  hold.step(null, 0);
  assert.equal(rest(hold, 1, 33, holdFor - 100), 0);
  assert.equal(rest(hold, 1, 33 + holdFor - 67, 3000), 1);
});

test("passing over a button presses nothing", () => {
  const hold = createHold();
  hold.step(null, 0);
  for (let turn = 0; turn < 6; turn += 1) {
    assert.equal(rest(hold, 2, 100 + turn * 1000, 400), 0);
    assert.equal(rest(hold, null, 520 + turn * 1000, 400), 0);
  }
});

test("a finger that already rests where a button appears does not press it, until it leaves and comes back", () => {
  const hold = createHold();
  assert.equal(rest(hold, 0, 0, 3000), 0);
  rest(hold, null, 3030, 400);
  assert.equal(rest(hold, 0, 3500, 1200), 1);
  hold.reset();
  assert.equal(rest(hold, 0, 5000, 3000), 0);
});

test("a picture without the finger does not start the count again, and a change of button does", () => {
  const hold = createHold();
  hold.step(null, 0);
  rest(hold, 1, 33, 500);
  rest(hold, null, 560, 100);
  assert.ok(hold.step(1, 700).share > 0.6);
  assert.equal(hold.step(2, 733).share, 0);
});
