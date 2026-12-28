import assert from "node:assert/strict";
import { test } from "node:test";
import { neckAngle, pointSegmentDistance, segmentCrossing } from "../src/geometry.js";

test("the neck points at the fretting hand from every direction", () => {
  for (const neck of [{ x: 3, y: 1 }, { x: -3, y: 1 }, { x: 0, y: 2 }, { x: -2, y: -1 }]) {
    const angle = neckAngle({ x: 0, y: 0 }, neck);
    const length = Math.hypot(neck.x, neck.y);
    assert.ok(Math.abs(-Math.sin(angle) * length - neck.x) < 1e-9);
    assert.ok(Math.abs(Math.cos(angle) * length - neck.y) < 1e-9);
  }
});

test("a sweep registers only when it crosses the string", () => {
  const start = { x: 0, y: 0 }, end = { x: 10, y: 0 };
  assert.equal(segmentCrossing({ x: 5, y: -5 }, { x: 5, y: 5 }, start, end).stringT, 0.5);
  assert.equal(segmentCrossing({ x: 5, y: 1 }, { x: 5, y: 5 }, start, end), null);
  assert.deepEqual(pointSegmentDistance({ x: 2, y: 3 }, start, end), { distance: 3, t: 0.2 });
});
