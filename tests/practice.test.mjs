import assert from "node:assert/strict";
import test from "node:test";
import { createPractice, hardPart, nextStep, tipFor } from "../src/practice.js";
import { partFor, pathFor, readTune } from "../src/songs.js";
import { scaleModes } from "../src/state.js";

const voices = ["guitar", "metal", "bass", "piano", "synth", "drums"];

test("tunes are read with lengths and rests", () => {
  assert.deepEqual(readTune("C4 -:2 F#4:1.5"), [{ beat: 0, length: 1, id: 60 }, { beat: 3, length: 1.5, id: 66 }]);
});

test("every song can be played on its instrument: right key, inside the keyboard, whole bars", () => {
  for (const voice of voices) {
    const ids = pathFor(voice).map(({ id }) => id);
    assert.equal(new Set(ids).size, ids.length);
    for (const song of pathFor(voice)) {
      const { steps, length, bars, scale } = partFor(song, voice);
      assert.ok(steps.length >= 4, `${voice} ${song.id}`);
      assert.ok(Number.isInteger(bars) && scale >= 0);
      for (const { id, beat } of steps) {
        assert.ok(beat >= 0 && beat < length);
        if (["piano", "synth"].includes(voice)) assert.ok(id >= 48 && id <= 83 && scaleModes[scale].notes.includes(id % 12), `${song.id} ${id}`);
        else if (voice === "drums") assert.ok(["kick", "snare", "hat"].includes(id));
        else assert.ok(id >= 0 && id < 7);
      }
      // Melody and chords have to be equally long, or the backing falls apart.
      if (song.melody.length) {
        const end = (notes) => Math.ceil(Math.max(...notes.map((note) => note.beat + note.length)) / song.bar);
        assert.equal(end(song.melody), end(song.harmony), `${song.id} melody and chords`);
      }
    }
  }
});

const steps = [60, 62, 64, 65].map((id, beat) => ({ id, beat, length: 1 }));
const make = (settings) => createPractice({ steps, bar: 4, length: 4, secondsPerBeat: 0.5, ...settings });

test("waiting: the song moves on only with the right note", () => {
  const run = make({ mode: "wait" });
  assert.equal(run.play(62, 0).verdict, "wrong");
  assert.equal(run.beatAt(99), 0);
  assert.equal(run.play(60, 0).verdict, "good");
  assert.equal(run.beatAt(99), 1);
  [62, 64, 65].forEach((id) => run.play(id, 0));
  assert.ok(run.done);
  assert.equal(run.play(60, 0), null);
  assert.equal(run.result().score, 0.75);
  assert.equal(run.result().stars, 1);
});

test("in time: early, on time, late and missed", () => {
  const run = make({ mode: "time" });
  run.start(10);
  assert.equal(run.play(60, 9.85).verdict, "early");
  assert.equal(run.play(62, 10.52).verdict, "good");
  assert.equal(run.play(64, 11.18).verdict, "late");
  assert.equal(run.play(70, 11.5).verdict, "wrong");
  assert.deepEqual(run.tick(11.7), []);
  assert.equal(run.tick(11.8).length, 1);
  assert.ok(run.done);
  assert.deepEqual(run.result().tally, { good: 1, early: 1, late: 1, missed: 1, wrong: 1 });
});

test("in time: playing between the notes is not a mistake, and a perfect run earns three stars", () => {
  const run = make({ mode: "time", secondsPerBeat: 1 });
  run.start(0);
  steps.forEach(({ id }, beat) => { assert.equal(run.play(id, beat).verdict, "good"); assert.equal(run.play(48, beat + 0.5), null); });
  assert.equal(run.result().stars, 3);
});

test("notes on the same beat count in any order", () => {
  const run = createPractice({ steps: [{ id: "kick", beat: 0 }, { id: "hat", beat: 0 }, { id: "snare", beat: 1 }], bar: 4, length: 4 });
  assert.equal(run.play("hat", 0).verdict, "good");
  assert.equal(run.beatAt(0), 0);
  assert.equal(run.play("kick", 0).verdict, "good");
  assert.equal(run.beatAt(0), 1);
});

test("the hard part is the two worst bars, and none after a clean run", () => {
  const notes = Array.from({ length: 16 }, (_, beat) => ({ beat, tries: 0, verdict: beat === 9 || beat === 10 ? "missed" : "good" }));
  assert.deepEqual(hardPart(notes, 4, 0, 16), { from: 4, to: 12 });
  assert.equal(hardPart(notes.map((note) => ({ ...note, verdict: "good" })), 4, 0, 16), null);
});

test("there is always exactly one tip", () => {
  for (const family of ["keys", "chords", "drums"]) for (const mode of ["wait", "time"]) {
    for (const kind of ["good", "early", "late", "missed", "wrong"]) {
      const tally = { good: 1, early: 0, late: 0, missed: 0, wrong: 0, [kind]: 9 };
      assert.ok(tipFor(family, { tally, score: kind === "good" ? 1 : 0.2 }, mode).length > 10);
    }
  }
});

test("just tap: every tap plays what comes next, chords and drums on one beat together", () => {
  const steps = [{ beat: 0, length: 1, id: "kick" }, { beat: 0, length: 1, id: "hat" }, { beat: 1, length: 1, id: "snare" }];
  const calm = createPractice({ steps, bar: 4, length: 4 });
  assert.deepEqual(calm.play(null, 0).group.map(({ id }) => id), ["kick", "hat"]);
  assert.equal(calm.play(null, 0).note.id, "snare");
  assert.ok(calm.done);
  const band = createPractice({ steps, bar: 4, length: 4, mode: "time", secondsPerBeat: 1 });
  assert.equal(band.play(null, 0), null);
  band.start(10);
  assert.equal(band.play(null, 10.05).group.length, 2);
  assert.equal(band.play(null, 10.5), null);
  assert.deepEqual(band.around(10.7).map(({ id }) => id), ["snare"]);
  assert.equal(band.play(null, 11.15).verdict, "late");
});

test("Play again always takes the next small step", () => {
  const range = { from: 0, to: 8 };
  assert.equal(nextStep({ mode: "tap", speed: 1, range: null, score: 1 }).begin.mode, "wait");
  assert.deepEqual(nextStep({ mode: "wait", speed: 1, range: null, score: 1 }).begin, { mode: "time", speed: 0.75 });
  assert.deepEqual(nextStep({ mode: "time", speed: 1, range: null, score: 0.5, hard: range }).begin, { range, speed: 0.75 });
  assert.equal(nextStep({ mode: "time", speed: 0.75, range: null, score: 0.9 }).begin.speed, 1);
  assert.ok(nextStep({ mode: "time", speed: 1, range: null, score: 0.9 }).done);
  assert.ok(!nextStep({ mode: "time", speed: 1, range: null, score: 0.3 }).done);
  assert.ok(nextStep({ mode: "time", speed: 1, range, score: 0.9 }).whole);
});
