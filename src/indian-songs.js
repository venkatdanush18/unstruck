// Lessons and songs for dholak, tabla, sitar and harmonium. The rhythms (Teental, Keherwa, Dadra) are traditional; the tunes were written
// for Unstruck. Sa is C. lead: what the player plays, by voice. ensemble: who plays along. Pure data, tested in tests/indian.test.mjs.
import { readTheka, sitarZone } from "./indian.js";
import { scaleModes } from "./state.js";
import { readTune } from "./tune.js";

const drums = (text, times) => ({ tabla: readTheka(text, times), dholak: readTheka(text, times, "dholak") });
const tune = (text) => ({ sitar: readTune(text), harmonium: readTune(text) });
const entry = (kind, id, title, says, settings) => ({ kind, id, title, says, by: kind === "song" ? "Unstruck" : undefined, scale: "bhupali", tempo: 80, bar: 4, melody: [], harmony: [], ...settings });

const drumBasics = [
  entry("basic", "first", "First strokes", "Left index finger: Ge, the deep one. Right index finger: Na, the bright one.", { lead: drums("Ge:2 Na:2 Ge:2 Na:2 Ge Ge Na:2 Ge Ge Na:2", 1) }),
  entry("basic", "steady", "Steady hands", "Na on every beat. Then both hands take turns.", { lead: drums("Na Na Na Na Ge Na Ge Na", 2) }),
  entry("basic", "steps", "Dha: both hands", "Ge and Na at the same moment. A tabla player calls it Dha.", { lead: drums("Dha:2 Dha:2 Dha Na Dha Na", 2) }),
];
const tuneBasics = [
  entry("basic", "first", "Sa, Ga, Pa", "The three notes to feel at home. The song waits for you.", { scale: "cmajor", lead: tune("C4:2 C4:2 E4:2 E4:2 G4:2 G4:2 C4:4"), tempo: 72 }),
  entry("basic", "steady", "Steady beat", "Same note, once on every beat.", { scale: "cmajor", lead: tune("C4 C4 C4 C4 E4 E4 E4 E4 G4 G4 G4 G4 C4 C4 C4 C4"), tempo: 72 }),
  entry("basic", "steps", "Sa Re Ga Ma Pa Dha Ni Sa", "Up and down: how every Indian singer starts the day.", { scale: "cmajor", lead: tune("C4 D4 E4 F4 G4 A4 B4 C5 C5 B4 A4 G4 F4 E4 D4 C4"), tempo: 72 }),
];

const teental = "Dha Dhin Dhin Dha Dha Dhin Dhin Dha Dha Tin Tin Ta Ta Dhin Dhin Dha";
const keherwa = "Dha:0.5 Ge:0.5 Na:0.5 Ti:0.5 Na:0.5 Ke:0.5 Dhi:0.5 Na:0.5";
const dadra = "Dha Dhin Na Dha Tin Na";

// The tune that goes round and round while a drummer practices, so that beat one can always be heard.
const lehra = "C4:2 E4 D4 C4 D4 E4 G4 A4:2 G4 E4 D4 E4 D4 D4";
const waltz = "C5:2 A4 G4:2 E4 D4:2 E4 G4:3";
const repeat = (text, times) => Array(times).fill(text).join(" ");

const taals = [
  entry("song", "teental", "Teental, 16 beats", "The best known rhythm of North India.", { lead: drums(teental, 4), ensemble: { sitar: readTune(repeat(lehra, 4)) }, tempo: 88, by: "Traditional" }),
  entry("song", "keherwa", "Keherwa, 8 beats", "The rhythm of songs, films and dancing.", { lead: drums(keherwa, 8), ensemble: { harmonium: readTune(repeat("C4 D4 E4 G4 A4 G4 E4 D4 C4 D4 E4 G4 A4 C5 A4 G4", 2)) }, tempo: 66, by: "Traditional" }),
  entry("song", "dadra", "Dadra, 6 beats", "It rocks like a swing: strong, light, light.", { bar: 3, lead: drums(dadra, 8), ensemble: { harmonium: readTune(repeat(waltz, 4)) }, tempo: 92, by: "Traditional" }),
];
const morning = "E4:2 D4 C4 D4 E4 G4:2 A4:2 G4 E4 D4:2 C4:2 E4 G4 A4:2 C5:2 A4 G4 E4 G4 E4 D4 C4:4 C5:2 A4 C5 A4 G4 E4:2 G4 A4 G4 E4 D4:4 E4 G4 A4 C5 A4 G4 E4 D4 E4 D4 C4 D4 C4:4";
const bhupali = entry("song", "bhupali", "Morning in Bhupali", "A raga of five notes. None of them can sound wrong.", { lead: tune(morning), ensemble: { tabla: readTheka(teental, 4) }, tempo: 84 });

// "Sangat" means playing together. All four instruments, 24 bars. parts: easy enough for a first try. band: what the others play.
const theme = "G4:2 A4 G4 E4 G4 D4:2 E4 G4 A4 C5 A4:4";
const answer = "C5:2 A4 G4 A4 G4 E4:2 D4 E4 G4 E4 D4:2 C4:2";
const high = "C5:2 C5 A4 C5:2 A4:2 G4 A4 C5 A4 G4:4";
const parts24 = [theme, answer, theme, answer, high, answer].join(" ");
const longNotes = "C4:4 E4:4 G4:4 A4:4 C5:4 G4:4 E4:4 C4:4 C4:4 E4:4 G4:4 A4:4 C5:4 G4:4 E4:4 C4:4 G4:4 A4:4 C5:4 G4:4 C5:4 G4:4 D4:4 C4:4";
const easyBeat = "Ge Na Ge Na";
const quickBeat = "Dha:0.5 Ge:0.5 Na:0.5 Na:0.5 Ta:0.5 Ke:0.5 Dha:0.5 Na:0.5";
const parts = { sitar: readTune(parts24), harmonium: readTune(longNotes), tabla: readTheka(easyBeat, 24), dholak: readTheka(easyBeat, 24, "dholak") };
const band = { sitar: parts.sitar, harmonium: parts.harmonium, tabla: readTheka(keherwa, 24), dholak: readTheka(`-:32 ${repeat(quickBeat, 16)}`, 1, "dholak") };
const sangat = entry("song", "sangat", "Sangat, the band song", "Sitar, harmonium, tabla and dholak, and you are one of them.", { lead: parts, ensemble: band, tempo: 96 });
// The same song for a stage, in the shape of bandSong (src/band/song.js).
export const sangatShow = { id: "sangat", title: "Sangat", by: "Unstruck", kind: "band", scale: "bhupali", tempo: 96, bar: 4, drone: true, melody: [], harmony: [], length: 96, parts, band };
export const ensembleLevels = { sitar: 0.5, harmonium: 0.5, tabla: 0.62, dholak: 0.5 };

export function indianPath(voice, songs) {
  if (voice === "dholak") return [...drumBasics, taals[1], taals[2], sangat];
  if (voice === "tabla") return [...drumBasics, taals[1], taals[2], taals[0], sangat];
  return [...tuneBasics, bhupali, sangat, ...songs];
}

// What this voice plays. The sitar's notes become places on its neck.
export function indianLead(lead, voice, scale) {
  const own = lead[voice] ?? lead;
  if (voice !== "sitar") return own;
  const { notes } = scaleModes.find(({ id }) => id === scale);
  return own.map((note) => ({ ...note, id: sitarZone(note.id, notes) }));
}
