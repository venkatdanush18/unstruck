// Lessons and songs for Learn. Every tune here is traditional or in the public domain, except the ones marked "Unstruck", written for this app.
// Pure data and functions, tested in tests/practice.test.mjs. Times are beats from the start of the song.
import { indianLead, indianPath } from "./indian-songs.js";
import { scaleModes } from "./state.js";
import { readTune } from "./tune.js";

export { readTune };

export const lowestKey = 48;
const families = { piano: "keys", synth: "keys", guitar: "chords", metal: "chords", bass: "chords", drums: "drums", dholak: "drums", tabla: "drums", sitar: "neck", harmonium: "keys" };
export const familyOf = (voice) => families[voice];

// "C C F:2" - chords of the key by name, one bar each unless a length in beats is given.
function readChords(text, names, barLength) {
  let beat = 0;
  return text.trim().split(/\s+/).map((word) => {
    const [name, length] = word.split(":");
    const chord = { beat, length: Number(length ?? barLength), id: names.indexOf(name) };
    if (chord.id < 0) throw new Error(`Unknown chord ${name}`);
    beat += chord.length;
    return chord;
  });
}
const inC = ["C", "Dm", "Em", "F", "G", "Am", "Bdim"];
const inAm = ["Am", "Bdim", "C", "Dm", "Em", "F", "G"];
const inEm = ["Em", "F#dim", "G", "Am", "Bm", "C", "D"];

// One bar of drums as rows of hits, repeated for the whole song. Positions are beats within the bar.
const drumBar = (rows, bars, barLength = 4) => Array.from({ length: bars }, (_, bar) => Object.entries(rows).flatMap(([id, beats]) => beats.map((beat) => ({ beat: bar * barLength + beat, length: 0.5, id })))).flat().sort((a, b) => a.beat - b.beat);
const every = (chords, spacing) => chords.flatMap(({ beat, length, id }) => Array.from({ length: Math.max(1, Math.round(length / spacing)) }, (_, index) => ({ beat: beat + index * spacing, length: spacing, id })));

const ode = "E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4 D4 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4 C4 C4:2";
const twinkle = "C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2 G4 G4 F4 F4 E4 E4 D4:2 G4 G4 F4 F4 E4 E4 D4:2 C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2";
const jingle = "E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4 D4 E4:4 F4 F4 F4 F4 F4 E4 E4 E4 E4 D4 D4 E4 D4:2 G4:2 E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4 D4 E4:4 F4 F4 F4 F4 F4 E4 E4 E4 G4 G4 F4 D4 C4:4";
const grace = "-:2 G3 C4:2 E4 E4:2 D4 C4:2 A3 G3:2 G3 C4:2 E4 E4:2 D4 G4:5 E4 G4:2 E4 E4:2 D4 C4:2 A3 G3:2 G3 C4:2 E4 E4:2 D4 C4:3";
const night = "A4:2 C5:2 A4:2 F4:2 G4:2 E4:2 D4:2 G4:2 A4:2 C5:2 A4:2 F4:2 G4:2 E4:2 G4:2 A4:2";

const mary = "E4 D4 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 G4 G4:2 E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4:4";
const london = "G4:1.5 A4:.5 G4 F4 E4 F4 G4:2 D4 E4 F4:2 E4 F4 G4:2 G4:1.5 A4:.5 G4 F4 E4 F4 G4:2 D4:2 G4:2 E4 C4:3";
const brother = "C4 D4 E4 C4 C4 D4 E4 C4 E4 F4 G4:2 E4 F4 G4:2 G4:.5 A4:.5 G4:.5 F4:.5 E4 C4 G4:.5 A4:.5 G4:.5 F4:.5 E4 C4 C4 G3 C4:2 C4 G3 C4:2";
const row = "C4:3 C4:3 C4:2 D4 E4:3 E4:2 D4 E4:2 F4 G4:6 C5 C5 C5 G4 G4 G4 E4 E4 E4 C4 C4 C4 G4:2 F4 E4:2 D4 C4:6";
const birthday = "-:2 G3:.5 G3:.5 A3 G3 C4 B3:2 G3:.5 G3:.5 A3 G3 D4 C4:2 G3:.5 G3:.5 G4 E4 C4 B3 A3 F4:.5 F4:.5 E4 C4 D4 C4:3";
const saints = "- C4 E4 F4 G4:4 - C4 E4 F4 G4:4 - C4 E4 F4 G4:2 E4:2 C4:2 E4:2 D4:4 - E4 E4 D4 C4:3 C4 E4:2 G4:2 G4 G4 F4:2 -:2 E4 F4 G4:2 E4:2 C4:2 D4:2 C4:4";
const silent = "G3:1.5 A3:.5 G3 E3:3 G3:1.5 A3:.5 G3 E3:3 D4:2 D4 B3:3 C4:2 C4 G3:3 A3:2 A3 C4:1.5 B3:.5 A3 G3:1.5 A3:.5 G3 E3:3 A3:2 A3 C4:1.5 B3:.5 A3 G3:1.5 A3:.5 G3 E3:3 D4:2 D4 F4:1.5 D4:.5 B3 C4:3 E4:3 C4 G3 E3 G3:1.5 F3:.5 D3 C3:6";
const auld = "-:3 G3 C4:1.5 C4:.5 C4 E4 D4:1.5 C4:.5 D4 E4 C4:1.5 C4:.5 E4 G4 A4:3 A4 G4:1.5 E4:.5 E4 C4 D4:1.5 C4:.5 D4 E4 C4:1.5 A3:.5 A3 G3 C4:3 A4 G4:1.5 E4:.5 E4 C4 D4:1.5 C4:.5 D4 A4 G4:1.5 E4:.5 E4 G4 A4:3 C5 G4:1.5 E4:.5 E4 C4 D4:1.5 C4:.5 D4 E4 C4:1.5 A3:.5 A3 G3 C4:4";
const sleeves = "-:2 A3 C4:2 D4 E4:1.5 F4:.5 E4 D4:2 B3 G3:1.5 A3:.5 B3 C4:2 A3 A3:1.5 G3:.5 A3 B3:2 G3 E3:2 A3 C4:2 D4 E4:1.5 F4:.5 E4 D4:2 B3 G3:1.5 A3:.5 B3 C4:1.5 B3:.5 A3 G3:1.5 F3:.5 G3 A3:3 A3:3 G4:3 G4:1.5 F4:.5 E4 D4:2 B3 G3:1.5 A3:.5 B3 C4:2 A3 A3:1.5 G3:.5 A3 B3:2 G3 E3:3 G4:3 G4:1.5 F4:.5 E4 D4:2 B3 G3:1.5 A3:.5 B3 C4:1.5 B3:.5 A3 G3:1.5 F3:.5 G3 A3:6";

// level: 1 easy, 2 a little harder, 3 a challenge. Few notes, few jumps and few chords are easy.
const song = (id, title, by, level, { tune, chords, names = inC, scale = "cmajor", tempo, bar = 4, strum = 2 }) => ({ id, title, by, level, kind: "song", scale, tempo, bar, melody: readTune(tune), harmony: readChords(chords, names, bar), strum });
const songs = [
  song("mary", "Mary Had a Little Lamb", "Traditional", 1, { tune: mary, chords: "C C G C C C G C", tempo: 80, strum: 4 }),
  song("ode", "Ode to Joy", "Beethoven", 1, { tune: ode, chords: "C G C G C G C G:2 C:2", tempo: 84 }),
  song("twinkle", "Twinkle Twinkle", "Traditional", 1, { tune: twinkle, chords: "C F:2 C:2 F:2 C:2 G:2 C:2 C:2 F:2 C:2 G:2 C:2 F:2 C:2 G:2 C F:2 C:2 F:2 C:2 G:2 C:2", tempo: 84 }),
  song("london", "London Bridge", "Traditional", 1, { tune: london, chords: "C C G C C C G C", tempo: 84 }),
  song("brother", "Frère Jacques", "Traditional", 2, { tune: brother, chords: "C C C C C C C C", tempo: 84 }),
  song("row", "Row Row Row Your Boat", "Traditional", 2, { tune: row, chords: "C C C C C C C C C C C C G G C C", tempo: 132, bar: 3, strum: 3 }),
  song("birthday", "Happy Birthday", "P. and M. Hill", 2, { tune: birthday, chords: "C C G G C C F C:2 G:1 C", tempo: 84, bar: 3, strum: 3 }),
  song("saints", "When the Saints", "Traditional", 2, { tune: saints, chords: "C C C C C C C G C C C F F C C:2 G:2 C", tempo: 104 }),
  song("jingle", "Jingle Bells", "J. L. Pierpont", 2, { tune: jingle, chords: "C C C C F C G G C C C C F C G C", tempo: 100 }),
  song("grace", "Amazing Grace", "Traditional", 2, { tune: grace, chords: "C C C F C C C G G C C F C C G C", tempo: 80, bar: 3, strum: 3 }),
  song("night", "Night Drive", "Unstruck", 2, { tune: night, chords: "Am F C G Am F C G", names: inAm, scale: "aminor", tempo: 88 }),
  song("silent", "Silent Night", "F. X. Gruber", 3, { tune: silent, chords: "C C C C G G C C F F C C F F C C G G C C C G C C", tempo: 84, bar: 3, strum: 3 }),
  song("auld", "Auld Lang Syne", "Traditional", 3, { tune: auld, chords: "C C G C F C G F:2 G:2 C C G C F C G F:2 G:2 C", tempo: 88 }),
  song("sleeves", "Greensleeves", "Traditional", 3, { tune: sleeves, chords: "Am Am Am G G Am Am Em Em Am Am G G Am Em Am Am C C G G Am Am Em Em C C G G Am Em Am Am", names: inAm, scale: "aminor", tempo: 96, bar: 3, strum: 3 }),
];
const pick = (...ids) => ids.map((id) => songs.find((entry) => entry.id === id));
const march = { id: "march", title: "Iron March", by: "Unstruck", level: 1, kind: "song", scale: "eminor", tempo: 92, bar: 4, melody: [], strum: 1, harmony: readChords("Em:2 G:1 Am:1 Em:2 C:1 D:1 Em:2 G:1 Am:1 C:2 D:2 Em:2 G:1 Am:1 Em:2 C:1 D:1 C:2 D:2 Em:4", inEm, 4) };

const lesson = (id, title, says, lines) => ({ id, title, says, kind: "basic", scale: "cmajor", tempo: 72, bar: 4, melody: [], harmony: [], ...lines });
const basics = {
  keys: [
    lesson("first", "First notes", "A light falls onto each key. Play the key when it lands.", { lead: readTune("C4:2 C4:2 E4:2 E4:2 G4:2 G4:2 C4:4") }),
    lesson("steady", "Steady beat", "Same key, one note on every beat.", { lead: readTune("C4 C4 C4 C4 E4 E4 E4 E4 G4 G4 G4 G4 C4 C4 C4 C4") }),
    lesson("steps", "Five notes in a row", "Walk up and back down.", { lead: readTune("C4 D4 E4 F4 G4:2 G4:2 G4 F4 E4 D4 C4:4 C4 D4 E4 F4 G4 F4 E4 D4 C4:4") }),
  ],
  chords: [
    lesson("first", "First chords", "Move your left hand to the lit chord, then strum.", { lead: every(readChords("C C G G", inC, 4), 4) }),
    lesson("steady", "Steady strum", "One strum on every beat.", { lead: every(readChords("C C G C", inC, 4), 1) }),
    lesson("steps", "Changing chords", "Move early, strum on time.", { lead: every(readChords("C F G C C F G C", inC, 4), 2) }),
  ],
  drums: [
    lesson("first", "First hits", "A ring closes on each drum. Hit it when the ring is gone.", { lead: drumBar({ kick: [0], snare: [2] }, 4), tempo: 80 }),
    lesson("steady", "Steady hi-hat", "One hit on every beat.", { lead: drumBar({ hat: [0, 1, 2, 3] }, 4), tempo: 84 }),
    lesson("steps", "Kick and snare", "The heartbeat of every rock song.", { lead: drumBar({ kick: [0, 2], snare: [1, 3] }, 4), tempo: 84 }),
  ],
};

// The lessons and songs of one instrument, in the order to learn them.
export function pathFor(voice) {
  const family = familyOf(voice);
  if (!family) return [];
  if (["dholak", "tabla", "sitar", "harmonium"].includes(voice)) return indianPath(voice, pick("twinkle", "ode", "mary", "brother"));
  const list = voice === "metal" ? [march, ...pick("ode", "night", "saints", "sleeves")] : songs;
  return [...basics[family], ...list];
}

// The beat on drums gets busier with the level.
const grooves = { 1: { kick: [0], snare: [2] }, 2: { kick: [0, 2], snare: [1, 3] }, 3: { kick: [0, 2, 2.5], snare: [1, 3] } };
const lengthOf = (notes) => notes.reduce((end, { beat, length }) => Math.max(end, beat + length), 0);

// What the player has to play in a song: the tune on keys, chords on a neck, a beat on drums.
export function partFor(song, voice) {
  if (song.parts) return { steps: voice === "sitar" ? indianLead(song.parts, voice, song.scale) : song.parts[voice], length: song.length, bars: song.length / song.bar, scale: scaleModes.findIndex(({ id }) => id === song.scale) };
  const family = familyOf(voice);
  const length = Math.ceil(lengthOf([...(song.lead?.[voice] ?? (Array.isArray(song.lead) ? song.lead : [])), ...song.melody, ...song.harmony]) / song.bar) * song.bar;
  const bars = length / song.bar;
  const groove = song.bar === 3 ? { kick: [0], hat: song.level === 3 || song.tempo < 110 ? [1, 2] : [2] } : grooves[song.level] ?? grooves[2];
  const lead = song.lead?.[voice] || voice === "sitar" ? indianLead(song.lead ?? song.melody, voice, song.scale) : song.lead ?? (family === "keys" ? song.melody : family === "chords" ? every(song.harmony, song.strum) : drumBar(groove, bars, song.bar));
  return { steps: lead, length, bars, scale: scaleModes.findIndex(({ id }) => id === song.scale) };
}
