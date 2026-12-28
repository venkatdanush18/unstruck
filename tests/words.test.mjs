import assert from "node:assert/strict";
import test from "node:test";
import { sentence } from "../src/words.js";

test("messages in capitals become normal sentences", () => {
  assert.equal(sentence("SLIDE LEFT HAND · STRUM"), "Slide left hand · strum");
  assert.equal(sentence("KEY · A MINOR"), "Key · A minor");
  assert.equal(sentence("PLUG IN A MIDI DEVICE"), "Plug in a MIDI device");
  assert.equal(sentence("C4–G4 · FIVE NOTES"), "C4–G4 · five notes");
});

test("text that is already a sentence stays as it is", () => assert.equal(sentence("Sweep across the strings"), "Sweep across the strings"));
