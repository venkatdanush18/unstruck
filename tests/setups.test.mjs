import assert from "node:assert/strict";
import { test } from "node:test";
import { createPreset, exportPresets, mergeImportedPresets, parsePresets } from "../src/setup-format.js";

const original = '[{"id":"old-1","name":"Old gig","tone":{"amp":0.76,"sustain":1.3,"room":0.3,"vibrato":0.1},"sensitivity":0.5,"scale":2,"guitarTone":"lead","tempo":120}]';

test("setups saved by the original app still load unchanged", () => {
  assert.deepEqual(parsePresets(original), JSON.parse(original));
});

test("a saved setup survives a round trip and keeps the original fields", () => {
  const tone = { amp: 0.68, sustain: 1, room: 0.18, vibrato: 0.42 };
  const preset = createPreset({ id: "a", name: "  A name that is longer than twenty-eight  ", tone, sensitivity: 0.36, scale: 0, guitarTone: "clean", tempo: 92 });
  tone.amp = 0;
  assert.equal(preset.tone.amp, 0.68);
  assert.equal(preset.name.length, 28);
  assert.deepEqual(Object.keys(preset), Object.keys(JSON.parse(original)[0]));
  assert.deepEqual(parsePresets(JSON.stringify([preset])), [preset]);
});

test("damaged storage never breaks the app", () => {
  for (const text of [null, "", "{", "{}", "5", "null"]) assert.deepEqual(parsePresets(text), []);
  assert.deepEqual(parsePresets('[null,{"id":"x"},{"id":"y","name":"ok"}]'), [{ id: "y", name: "ok" }]);
});

test("exported setups import elsewhere without replacing or duplicating anything", () => {
  const saved = parsePresets(original);
  const file = exportPresets([...saved, { id: "new", name: "New" }]);
  const merged = mergeImportedPresets([{ ...saved[0], name: "Edited here" }], file);
  assert.equal(merged.added, 1);
  assert.equal(merged.skipped, 1);
  assert.deepEqual(merged.presets.map((preset) => preset.name), ["Edited here", "New"]);
  assert.equal(mergeImportedPresets([], original).added, 1);
  for (const text of ["", "nope", "{}", "null", "5"]) assert.equal(mergeImportedPresets(saved, text).presets.length, 1);
});
