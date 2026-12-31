// The second half of the noise cancellation. The browser takes steady noise out of the voice; this closes the microphone between words,
// so a fan, a room or the instruments from the speakers do not leak into the pauses. Pure numbers, tested in tests/voice.test.mjs.
export function createGate(rate) {
  const ahead = Math.round(rate * 0.006);
  const memory = new Float32Array(ahead);
  const perSample = (seconds) => 1 - Math.exp(-1 / (rate * seconds));
  const [opening, closing, louder, quieter] = [perSample(0.004), perSample(0.11), perSample(0.003), perSample(0.045)];
  let [at, level, floor, gain, openUntil, time] = [0, 0, 0.002, 0, 0, 0];
  let isOpen = false;
  // input and output may be the same array. Returns how open the gate is, 0 to 1.
  return function process(input, output) {
    for (let index = 0; index < input.length; index += 1) {
      const loud = Math.abs(input[index]);
      level += (loud - level) * (loud > level ? louder : quieter);
      // The floor drops with the room at once and climbs very slowly, so a long sung note is not mistaken for noise.
      floor = level < floor ? floor + (level - floor) * 0.002 : Math.min(0.02, floor * (1 + 0.25 / rate));
      floor = Math.max(floor, 0.0004);
      if (level > Math.max(floor * 3.6, 0.0035)) { isOpen = true; openUntil = time + rate * 0.16; }
      else if (time > openUntil || level < floor * 1.4) isOpen = time < openUntil;
      gain += ((isOpen ? 1 : 0) - gain) * (isOpen ? opening : closing);
      time += 1;
      // The sound itself waits a moment, so the gate is open before the first consonant arrives.
      const late = memory[at];
      memory[at] = input[index];
      at = (at + 1) % ahead;
      output[index] = late * gain;
    }
    return gain;
  };
}
