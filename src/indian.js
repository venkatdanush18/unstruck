// What the Indian instruments share: the names of the notes, the places on the sitar's neck, and the strokes of the tabla.
// Pure data and functions, tested in tests/indian.test.mjs.

export const indianVoices = ["dholak", "tabla", "sitar", "harmonium"];
export const droneVoices = new Set(["sitar", "harmonium"]);

// The notes seen from Sa, the home note. Small letters are the lower (komal) form; "Ma+" is the raised Ma.
const swaras = ["Sa", "re", "Re", "ga", "Ga", "Ma", "Ma+", "Pa", "dha", "Dha", "ni", "Ni"];
const pitchClass = (midi) => (midi % 12 + 12) % 12;

// Sa is the first note of the chosen key. Without a key it is A, as for the chords.
export const saOf = (notes) => (notes ? notes[0] : 9);
export const swara = (midi, notes) => swaras[pitchClass(midi - saOf(notes))];

export const sitarZoneCount = 8;
export const sitarFreeCount = 13;
// The lowest Sa on the sitar's playing string, between C3 and B3.
const sitarSa = (notes) => 48 + pitchClass(saOf(notes) - 48);

// The note of every place on the neck, from the head to the body. Easy play keeps to the raga; otherwise every half step is there.
export function sitarNotes(notes, easy = true) {
  const sa = sitarSa(notes);
  if (!easy) return Array.from({ length: sitarFreeCount }, (_, step) => sa + step);
  const steps = notes ? notes.map((note) => pitchClass(note - notes[0])).sort((a, b) => a - b) : [0, 2, 3, 5, 7, 8, 10];
  return Array.from({ length: sitarZoneCount }, (_, zone) => sa + 12 * Math.floor(zone / steps.length) + steps[zone % steps.length]);
}

// Strings from the thumb's side to the floor: the high drone (chikari), low Pa, low Sa, and the string that plays the tune.
export const tuneString = 3;
export function sitarStrings(zone, notes, easy = true) {
  const sa = sitarSa(notes);
  return [sa + 12, sa - 5, sa - 12, sitarNotes(notes, easy)[zone]];
}
// Thumb, index, middle, ring and little finger. Index and middle finger share the tune, so quick notes can take turns.
export const sitarFingers = [0, tuneString, tuneString, 2, null];

// Songs are written with Sa between C4 and B4. Returns the place on the neck, or -1 when the sitar does not have the note.
export function sitarZone(midi, notes) {
  const step = midi - 60 - pitchClass(saOf(notes));
  return sitarNotes(notes).findIndex((note) => note - sitarSa(notes) === step);
}

export const handDrums = { dholak: ["ge", "ke", "na", "te"], tabla: ["ge", "ke", "na", "tin", "te"] };
export const strokeNames = { ge: "Ge", ke: "Ke", na: "Na", tin: "Tin", te: "Te" };
// The left hand has the deep side, the right hand the bright one. Thumb, index, middle, ring, little finger.
export const handDrumFingers = {
  dholak: { left: [null, "ge", "ke", null, null], right: [null, "na", "te", null, null] },
  tabla: { left: [null, "ge", "ke", null, null], right: [null, "na", "tin", "te", null] },
};

// Two strokes at the same moment have a name of their own, as a tabla player would say it.
export function bolOf(ids) {
  const has = (id) => ids.includes(id);
  if (has("ge") && has("na")) return "Dha";
  if (has("ge") && has("tin")) return "Dhin";
  return strokeNames[ids.at(-1)];
}
const strokesOf = { Dha: ["ge", "na"], Dhin: ["ge", "tin"], Dhi: ["ge", "tin"], Ge: ["ge"], Ke: ["ke"], Na: ["na"], Ta: ["na"], Tin: ["tin"], Ti: ["tin"], Te: ["te"] };

// "Dha Dhin Dhin Dha" - one beat each unless a length is given: "Te:0.5". A dash is a rest.
export function readTheka(text, times = 1, voice = "tabla") {
  const words = text.trim().split(/\s+/).map((word) => word.split(":"));
  const cycle = words.reduce((sum, [, length = 1]) => sum + Number(length), 0);
  let beat = 0;
  const once = words.flatMap(([bol, length = 1]) => {
    const at = beat;
    beat += Number(length);
    if (bol === "-") return [];
    if (!strokesOf[bol]) throw new Error(`Unknown stroke ${bol}`);
    return strokesOf[bol].map((id) => ({ beat: at, length: Number(length), id }));
  });
  // A dholak has no Tin. Its Na does that job.
  if (voice === "dholak") for (const note of once) if (note.id === "tin") note.id = "na";
  return Array.from({ length: times }, (_, round) => once.map((note) => ({ ...note, beat: note.beat + round * cycle }))).flat();
}
