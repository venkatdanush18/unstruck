import assert from "node:assert/strict";
import test from "node:test";
import { cleanEntry, mergeSongs, mergeStars } from "../src/account/merge.js";
import { service } from "../src/account/config.js";
import { isRiff, keepRiff, sameRiff } from "../src/account/riff-code.js";

test("only the right riff opens, and the notes themselves are never kept", async () => {
  const kept = await keepRiff([1, 3, 4, 2]);
  assert.equal(await sameRiff([1, 3, 4, 2], kept), true);
  for (const other of [[1, 3, 4, 3], [2, 4, 3, 1], [1, 3, 4], [1, 3, 4, 2, 2], null]) assert.equal(await sameRiff(other, kept), false);
  assert.equal(await sameRiff([1, 3, 4, 2], null), false);
  assert.doesNotMatch(JSON.stringify(kept), /1\D*3\D*4\D*2"?[,}]?$/);
  assert.notEqual((await keepRiff([1, 3, 4, 2])).print, kept.print);
  assert.equal(isRiff([0, 5, 6, 1]), false);
});

test("stars keep the best of both computers", () => {
  assert.deepEqual(mergeStars({ "guitar:first": 1, "drums:rock": 3 }, { "guitar:first": 2, "piano:ode": 1 }), { "guitar:first": 2, "drums:rock": 3, "piano:ode": 1 });
  assert.deepEqual(mergeStars({ "guitar:first": 9 }, { "<img>": 3, "guitar:x": "3" }), { "guitar:first": 3 });
  assert.deepEqual(mergeStars(null, undefined), {});
});

test("a set list is never lost when two computers changed it", () => {
  const song = (name) => ({ name, voice: "guitar" });
  const names = (list) => list.map(({ name }) => name);
  assert.deepEqual(names(mergeSongs([song("A")], [song("B")], false)), ["B"]);
  assert.deepEqual(names(mergeSongs([song("A"), song("C")], [song("A"), song("B")], true)), ["A", "C", "B"]);
  assert.deepEqual(names(mergeSongs([song("A")], undefined, true)), ["A"]);
  assert.deepEqual(names(mergeSongs([], [song("A")], false)), ["A"]);
});

test("a recording from the account is checked before it is used", () => {
  assert.equal(cleanEntry({ id: "../x" }), null);
  assert.equal(cleanEntry(null), null);
  const entry = cleanEntry({ id: "abc-123", name: " My  song ", voice: "tuba", seconds: -4, peaks: [0.5, "x", 9], notes: "no" });
  assert.deepEqual([entry.name, entry.voice, entry.seconds, entry.peaks, entry.notes], ["My song", "air-strings", 0, [0.5, 0, 1], []]);
});

test("no secret key is ever in the code", () => {
  assert.doesNotMatch(service.key, /^sb_secret|service_role/);
  if (service.key.startsWith("ey")) assert.equal(JSON.parse(atob(service.key.split(".")[1])).role, "anon");
});
