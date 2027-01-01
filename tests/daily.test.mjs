import assert from "node:assert/strict";
import test from "node:test";
import { addPoints, cleanDays, compare, dayOf, paceFor, planFor, pointsOf, rounds, streakOf, weakest, withDay } from "../src/daily-plan.js";

const all = (points, asked = 10) => Array.from({ length: 10 }, () => [points, asked]);
const day = (name, fingers = all(6), pace = 1) => ({ day: name, pace, fingers });

test("five rounds make about five minutes and use every finger", () => {
  const plan = planFor([]);
  assert.equal(plan.length, rounds);
  const seconds = plan.reduce((total, { steps, pace }) => total + steps.length * pace, 0);
  assert.ok(seconds > 225 && seconds < 255, String(seconds));
  assert.equal(new Set(plan.flatMap(({ steps }) => steps.map(({ id }) => id))).size, 10);
  for (const { steps } of plan) steps.forEach(({ id, beat }, index) => {
    assert.ok(id >= 0 && id < 10 && beat === index);
    if (index) assert.notEqual(id, steps[index - 1].id, "never the same finger twice in a row");
  });
});

test("the weakest fingers get a round of their own", () => {
  const fingers = all(9);
  fingers[9] = [1, 10];
  fingers[2] = [3, 10];
  assert.deepEqual(weakest([day("2027-01-01", fingers)]), [9, 2]);
  assert.ok(planFor([day("2027-01-01", fingers)])[3].says.includes("right little finger"));
});

test("a good day makes the next one faster, within limits", () => {
  assert.ok(paceFor([day("a", all(9))]) < 1);
  assert.ok(paceFor([day("a", all(3))]) > 1);
  assert.equal(paceFor([day("a", all(6))]), 1);
  assert.equal(paceFor([day("a", all(10), 0.5)]), 0.5);
});

test("points per finger", () => {
  const points = pointsOf([{ id: 0, verdict: "good", tries: 0 }, { id: 0, verdict: "late", tries: 0 }, { id: 3, verdict: "missed", tries: 1 }, { id: 4, verdict: null, tries: 0 }]);
  assert.deepEqual([points[0], points[3], points[4]], [[1.7, 2], [0, 1], [0, 0]]);
  assert.deepEqual(addPoints(points, points)[0], [3.4, 4]);
});

test("improvement is today against the practices before", () => {
  const fingers = all(6);
  fingers[3] = [9, 10];
  const { best, fingers: list } = compare([day("2026-12-31")], day("2027-01-01", fingers));
  assert.equal(best.finger, 3);
  assert.ok(Math.abs(best.gain - 0.3) < 1e-9);
  assert.equal(list[0].gain, 0);
  assert.equal(compare([], day("2027-01-01", fingers)).best, null, "nothing to compare with on the first day");
});

test("days in a row, across a new year", () => {
  const days = ["2026-12-29", "2026-12-31", "2027-01-01"].map((name) => day(name));
  assert.equal(streakOf(days, new Date(2027, 0, 1, 23)), 2);
  assert.equal(streakOf(days, new Date(2027, 0, 2, 1)), 2);
  assert.equal(streakOf(days, new Date(2027, 0, 3)), 0);
  assert.equal(dayOf(new Date(2027, 0, 1)), "2027-01-01");
});

test("a short second practice does not replace a whole one, and broken storage is ignored", () => {
  const whole = day("2027-01-01");
  assert.deepEqual(withDay([whole], day("2027-01-01", all(1, 2))), [whole]);
  assert.equal(withDay([whole], day("2027-01-01", all(9, 12)))[0].fingers[0][0], 9);
  for (const broken of ["", "{}", "[1]", '[{"day":"x"}]', "null"]) assert.deepEqual(cleanDays(broken), []);
});
