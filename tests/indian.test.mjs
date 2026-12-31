// The Indian instruments: rhythms, the notes on the sitar's neck, and the songs made for them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { bolOf, handDrumFingers, handDrums, indianVoices, readTheka, sitarFreeCount, sitarNotes, sitarStrings, sitarZone, sitarZoneCount, swara } from "../src/indian.js";
import { indianLead, indianPath, sangatShow } from "../src/indian-songs.js";
import { jawari } from "../src/jawari.js";
import { scaleModes } from "../src/state.js";

const notesOf = (scale) => scaleModes.find(({ id }) => id === scale).notes;
const lengthOf = (notes) => Math.max(...notes.map(({ beat, length }) => beat + length));
const near = (value, wanted) => Math.abs(value - wanted) < 1e-6;

test("the rhythms last as many beats as their names say", () => {
  assert.equal(lengthOf(readTheka("Dha Dhin Dhin Dha Dha Dhin Dhin Dha Dha Tin Tin Ta Ta Dhin Dhin Dha")), 16);
  assert.equal(readTheka("Dha:2 - Na").at(-1).beat, 3);
  assert.equal(readTheka("Dha Na", 3).at(-1).beat, 5);
  assert.throws(() => readTheka("Boom"));
});

test("both hands together have a name of their own", () => {
  assert.equal(bolOf(["ge", "na"]), "Dha");
  assert.equal(bolOf(["tin", "ge"]), "Dhin");
  assert.equal(bolOf(["ke"]), "Ke");
});

test("every stroke has a finger, and every finger a stroke of its drum", () => {
  for (const [voice, ids] of Object.entries(handDrums)) {
    const used = Object.values(handDrumFingers[voice]).flat().filter(Boolean);
    assert.deepEqual([...used].sort(), [...ids].sort());
  }
});

test("the sitar has the right notes for every key, low to high", () => {
  for (const { notes } of scaleModes) {
    for (const [easy, count] of [[true, sitarZoneCount], [false, sitarFreeCount]]) {
      const places = sitarNotes(notes, easy);
      assert.equal(places.length, count);
      places.forEach((note, index) => {
        assert.ok(index === 0 || note > places[index - 1]);
        if (easy && notes) assert.ok(notes.map((step) => step % 12).includes(note % 12));
      });
      assert.equal(swara(places[0], notes), "Sa");
      assert.deepEqual(sitarStrings(0, notes, easy).map((note) => swara(note, notes)), ["Sa", "Pa", "Sa", "Sa"]);
    }
  }
});

test("the notes of a raga are called by their Indian names", () => {
  assert.deepEqual(sitarNotes(notesOf("bhupali")).slice(0, 6).map((note) => swara(note, notesOf("bhupali"))), ["Sa", "Re", "Ga", "Pa", "Dha", "Sa"]);
  assert.ok(sitarNotes(notesOf("yaman")).map((note) => swara(note, notesOf("yaman"))).includes("Ma+"));
});

test("every Indian lesson can be played on its instrument, and nobody plays longer than the song", () => {
  for (const voice of indianVoices) {
    const songs = indianPath(voice, []);
    assert.ok(songs.some(({ id }) => id === "sangat"));
    for (const song of songs) {
      const lead = indianLead(song.lead, voice, song.scale);
      const name = `${voice} ${song.id}`;
      assert.ok(lead.length > 3, name);
      for (const note of lead) {
        if (handDrums[voice]) assert.ok(handDrums[voice].includes(note.id), `${name} ${note.id}`);
        else if (voice === "sitar") assert.ok(note.id >= 0 && note.id < sitarZoneCount, `${name} beat ${note.beat}`);
        else assert.ok(note.id >= 48 && note.id <= 72, `${name} ${note.id}`);
      }
      const length = lengthOf(lead);
      assert.ok(near(length % song.bar, 0) || near(length % song.bar, song.bar), `${name} is ${length} beats long`);
      for (const [other, notes] of Object.entries(song.ensemble ?? {})) assert.ok(lengthOf(notes) <= length + 1e-6, `${name}: ${other} plays ${lengthOf(notes)} of ${length} beats`);
    }
  }
});

test("the band song has all four players for all 96 beats", () => {
  for (const group of [sangatShow.parts, sangatShow.band]) {
    assert.deepEqual(Object.keys(group).sort(), [...indianVoices].sort());
    for (const [voice, notes] of Object.entries(group)) assert.ok(near(lengthOf(notes), sangatShow.length), voice);
  }
});

test("the sitar's sound starts at once, stays in range and dies away", () => {
  const rate = 8000;
  const sound = jawari(146.8, 2, rate);
  const loud = (from, to) => Math.max(...sound.slice(from * rate, to * rate).map(Math.abs));
  assert.ok(sound.every(Number.isFinite));
  assert.ok(loud(0, 2) <= 1.001);
  assert.ok(loud(0, 0.03) > 0.3 * loud(0, 2));
  assert.ok(loud(1.8, 2) < 0.5 * loud(0, 0.5));
});
