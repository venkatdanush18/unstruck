import assert from "node:assert/strict";
import test from "node:test";
import { indianMembers, members } from "../src/band/members.js";
import { bandSong, levels, shows } from "../src/band/song.js";
import { partFor } from "../src/songs.js";
import { scaleModes } from "../src/state.js";

test("every member has a part to play and one for when somebody else plays", () => {
  const scale = scaleModes.find(({ id }) => id === bandSong.scale).notes;
  for (const { voice } of members) {
    const { steps, length, bars } = partFor(bandSong, voice);
    assert.equal(length, bandSong.length);
    assert.equal(bars, length / 4);
    if (voice === "air-strings") { assert.equal(steps.length, 0); continue; }
    assert.ok(levels[voice] > 0);
    for (const notes of [steps, bandSong.band[voice]]) {
      assert.ok(notes.length > 20, voice);
      notes.forEach((note, index) => {
        assert.ok(note.beat >= (notes[index - 1]?.beat ?? 0) && note.beat < length, `${voice} is in order and inside the song`);
        if (["piano", "synth"].includes(voice)) assert.ok(note.id >= 48 && note.id <= 83 && scale.includes(note.id % 12), `${voice} ${note.id}`);
        else if (voice === "drums") assert.ok(["kick", "snare", "hat", "cymbal"].includes(note.id));
        else assert.ok(note.id >= 0 && note.id < 7);
      });
    }
  }
});

test("a player never has two things to do at once, and never faster than one a beat", () => {
  for (const steps of Object.values(bandSong.parts)) for (let index = 1; index < steps.length; index += 1) assert.ok(steps[index].beat - steps[index - 1].beat >= 1);
});

test("the Indian band has a player, a part and a loudness for everybody in its song", () => {
  const song = shows.indian;
  assert.deepEqual(indianMembers.map(({ voice }) => voice).sort(), Object.keys(song.band).sort());
  for (const { voice } of indianMembers) {
    const { steps, length } = partFor(song, voice);
    assert.equal(length, song.length);
    assert.ok(steps.length > 20 && levels[voice] > 0, voice);
    for (const { beat } of [...steps, ...song.band[voice]]) assert.ok(beat >= 0 && beat < length);
  }
  // On the sitar a step is a place on the neck, not a midi number.
  for (const { id } of partFor(song, "sitar").steps) assert.ok(id >= 0 && id < 12, `place ${id}`);
});
