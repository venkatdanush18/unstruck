// "E4 E4 F4:2 -:1" - a note with its length in beats (1 when left out). A dash is a rest.
const steps = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function readTune(text) {
  let beat = 0;
  return text.trim().split(/\s+/).flatMap((word) => {
    const [name, length = "1"] = word.split(":");
    const at = beat;
    beat += Number(length);
    if (name === "-") return [];
    const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name);
    return [{ beat: at, length: Number(length), id: 12 * (Number(octave) + 1) + steps[letter] + (sharp ? 1 : 0) }];
  });
}
