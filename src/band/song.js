// The band's song, "Lights Up", written for Unstruck. Pure data, tested in tests/band.test.mjs. Times are beats from the start.
// parts: what a player has to do, simple enough for a first try. band: what the others play, which is richer.
import { ensembleLevels, sangatShow } from "../indian-songs.js";
import { readTune } from "../tune.js";

const names = ["Am", "Bdim", "C", "Dm", "Em", "F", "G"];
const sections = [
  { id: "intro", chords: "Am F" },
  { id: "verse", chords: "Am F C G Am F C G" },
  { id: "chorus", chords: "F G Am Am F G C G" },
  { id: "verse", chords: "Am F C G" },
  { id: "chorus", chords: "F G Am Am F G C G" },
  { id: "end", chords: "Am" },
];
let at = 0;
const bars = sections.flatMap(({ id, chords }) => chords.split(" ").map((name, index) => ({ section: id, first: index === 0, chord: names.indexOf(name), beat: at++ * 4 })));
const length = at * 4;

const verseTune = ["E4:2 A4 B4", "C5:2 A4:2", "G4:2 E4 G4", "D5:2 B4:2", "E4:2 A4 B4", "C5:2 A4:2", "G4 A4 G4 E4", "D4:4"];
const chorusTune = ["A4 C5 F5:2", "D5 B4 G4:2", "A4 C5 E5:2", "E5 D5 C5:2", "A4 C5 F5:2", "D5 B4 G4:2", "E5 D5 C5:2", "B4:4"];
const verseHigh = { Am: "E4:4", F: "F4:4", C: "G4:4", G: "D4:4" };
const chorusHigh = { Am: "E5:2 C5:2", F: "C5:2 A4:2", C: "G4:2 E4:2", G: "D5:2 B4:2" };

// Writes one bar after another. write(bar, place in its section) gives notes counted from the start of that bar.
function score(write) {
  let place = 0;
  return bars.flatMap((bar) => {
    place = bar.first ? 0 : place + 1;
    return write(bar, place).map((note) => ({ length: 1, ...note, beat: bar.beat + note.beat }));
  }).sort((a, b) => a.beat - b.beat);
}
const strums = (beats, chord, size) => beats.map((beat, index) => ({ beat, id: chord, length: size ?? (beats[index + 1] ?? 4) - beat }));
const hits = (rows) => Object.entries(rows).flatMap(([id, beats]) => beats.map((beat) => ({ beat, id, length: 0.5 })));

const tune = score(({ section }, place) => readTune({ intro: "A4:4", end: "A4:4" }[section] ?? (section === "verse" ? verseTune : chorusTune)[place]));
const high = score(({ section, chord }) => readTune({ intro: "E4:4", end: "E4:4" }[section] ?? (section === "verse" ? verseHigh : chorusHigh)[names[chord]]));

export const bandSong = {
  id: "lights-up", title: "Lights Up", by: "Unstruck", kind: "band", scale: "aminor", tempo: 100, bar: 4, melody: [], harmony: [], length,
  parts: {
    piano: tune,
    synth: high,
    guitar: score(({ section, chord }) => strums(section === "end" || section === "intro" ? [0] : [0, 2], chord)),
    metal: score(({ section, chord }) => strums(section === "chorus" ? [0, 2] : [0], chord)),
    bass: score(({ section, chord }) => strums(section === "end" ? [0] : section === "chorus" ? [0, 1, 2, 3] : [0, 2], chord)),
    drums: score(({ section }) => hits(section === "end" ? { kick: [0] } : section === "intro" ? { hat: [0, 1, 2, 3] } : { kick: [0, 2], snare: [1, 3] })),
    "air-strings": [],
  },
  band: {
    piano: tune,
    synth: high,
    guitar: score(({ section, chord }) => strums(section === "end" ? [0] : section === "intro" ? [0, 2] : section === "verse" ? [0, 1.5, 2.5] : [0, 1, 1.5, 2.5, 3], chord)),
    metal: score(({ section, chord }) => section === "chorus" ? strums([0, 1.5, 2, 3.5], chord) : section === "end" ? strums([0], chord) : []),
    bass: score(({ section, chord }) => section === "intro" ? [] : strums(section === "end" ? [0] : section === "chorus" ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] : [0, 1.5, 2, 3], chord)),
    drums: score(({ section, first }) => section === "intro" ? hits({ hat: [0, 1, 2, 3], kick: [0] }) : section === "end" ? hits({ kick: [0], cymbal: [0] })
      : section === "verse" ? hits({ kick: [0, 2], snare: [1, 3], hat: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] })
        : hits({ kick: [0, 1.5, 2], snare: [1, 3], hat: first ? [1, 2, 3] : [0, 1, 2, 3], ...(first ? { cymbal: [0] } : {}) })),
    "air-strings": [],
  },
};
// How loud each of the others is, so that the player is always in front.
export const levels = { piano: 0.6, synth: 0.42, guitar: 0.42, metal: 0.38, bass: 0.62, drums: 0.55, ...ensembleLevels };
export const shows = { rock: bandSong, indian: sangatShow };
