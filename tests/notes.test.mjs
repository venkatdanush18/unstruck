import assert from "node:assert/strict";
import test from "node:test";
import { createNotes, loudness, noteSize } from "../src/hologram/notes.js";

test("louder notes send up bigger symbols", () => {
  assert.equal(loudness(0.3), 0);
  assert.equal(loudness(2), 1);
  assert.ok(noteSize(0.45) < noteSize(0.8) && noteSize(0.8) < noteSize(1.25));
  assert.ok(noteSize(1.25) > noteSize(0.45) * 3);
});

test("symbols rise, end by themselves and never pile up", () => {
  const notes = createNotes();
  notes.update(0, 10.8);
  const seen = () => notes.group.children.filter(({ visible }) => visible);
  notes.raise(0, 0, 1, 1000);
  notes.raise(0, 0, 1, 1050);
  notes.update(1100, 10.8);
  assert.equal(seen().length, 1, "one place sends up one symbol at a time");
  const start = seen()[0].position.y;
  notes.update(1900, 10.8);
  assert.ok(seen()[0].position.y > start + 1);
  for (let index = 0; index < 40; index += 1) notes.raise(index, 0, 1, 2000);
  notes.update(2010, 10.8);
  assert.equal(seen().length, 12);
  notes.update(9000, 10.8);
  assert.equal(seen().length, 0);
  assert.equal(notes.busy(), false);
});
