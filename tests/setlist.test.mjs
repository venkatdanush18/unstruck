import assert from "node:assert/strict";
import test from "node:test";
import { cleanSong, moveSong, parseSetList, removeSong } from "../src/setlist-format.js";

test("a stored list survives damage: bad songs are dropped, bad values get defaults", () => {
  assert.deepEqual(parseSetList("not json"), []);
  assert.deepEqual(parseSetList('{"a":1}'), []);
  const list = parseSetList(JSON.stringify([{ name: "Opener", voice: "metal", sound: "solo", scale: "eminor", tempo: 140 }, { name: "x", voice: "kazoo" }, null, { name: " ", voice: "piano", sound: "nope", tempo: 9999, tone: { amp: "loud" } }]));
  assert.equal(list.length, 2);
  assert.deepEqual([list[0].sound, list[0].scale, list[0].tempo, list[0].easyPlay], ["solo", "eminor", 140, true]);
  assert.deepEqual([list[1].name, list[1].sound, list[1].tempo, list[1].tone.amp], ["Song", "grand", 220, 0.68]);
});

test("a song reads back exactly as it was saved", () => {
  const song = cleanSong({ name: "Ballad", voice: "piano", sound: "electric", scale: "gmajor", tempo: 68, easyPlay: false, color: "#FF00AA", tone: { amp: 0.5, sustain: 1.2, room: 0.3, vibrato: 0 } });
  assert.deepEqual(parseSetList(JSON.stringify([song])), [song]);
});

test("moving and removing keeps the open song open", () => {
  const list = ["a", "b", "c"];
  assert.deepEqual(moveSong(list, 1, -1, 1), { list: ["b", "a", "c"], at: 0 });
  assert.deepEqual(moveSong(list, 0, -1, 2), { list, at: 2 });
  assert.deepEqual(removeSong(list, 0, 2), { list: ["b", "c"], at: 1 });
  assert.deepEqual(removeSong(list, 2, 2), { list: ["a", "b"], at: -1 });
});
