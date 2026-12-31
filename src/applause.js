// Clapping made from noise, so there is no sound file to load. Pure numbers, tested in tests/recordings.test.mjs.
// Each clap is a very short burst with its own tone and place. A crowd is many people, each clapping at their own steady pace.
export function clapSamples(rate, { seconds = 4.6, people = 34, random = Math.random } = {}) {
  const length = Math.round(rate * seconds);
  const [left, right] = [new Float32Array(length), new Float32Array(length)];
  for (let person = 0; person < people; person += 1) {
    const pace = 0.19 + random() * 0.12;
    const joins = random() ** 2 * 0.7;
    const stops = seconds * (0.55 + random() * 0.4);
    const tone = 900 + random() * 1500;
    const pan = random();
    const loud = 0.35 + random() * 0.65;
    for (let at = joins; at < stops; at += pace * (0.92 + random() * 0.16)) {
      const from = Math.round(at * rate);
      const size = Math.min(length - from, Math.round(rate * 0.034));
      // A resonance in the palm: noise through a narrow filter that dies away within 30 ms.
      const turn = 2 * Math.cos(2 * Math.PI * tone * (0.94 + random() * 0.12) / rate) * 0.955;
      let [one, two] = [0, 0];
      const level = loud * (1 - Math.max(0, at / seconds - 0.5) * 1.5);
      for (let index = 0; index < size; index += 1) {
        const value = (random() * 2 - 1) * Math.exp(-index / (rate * 0.005)) + turn * one - 0.912 * two;
        two = one;
        one = value;
        left[from + index] += value * level * (1 - pan * 0.75);
        right[from + index] += value * level * (0.25 + pan * 0.75);
      }
    }
  }
  let peak = 0;
  for (const side of [left, right]) for (const value of side) peak = Math.max(peak, Math.abs(value));
  for (const side of [left, right]) for (let index = 0; index < length; index += 1) side[index] *= 0.8 / (peak || 1);
  return [left, right];
}
