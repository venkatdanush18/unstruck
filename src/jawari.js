// Pure sound without the browser, so it can be made in a worker. Tested in tests/indian.test.mjs.
// A string over a flat, curved bridge (jawari) buzzes: its bright overtones wake up one after another, from high to low, and that is
// the voice of the sitar and the tanpura. depth: 0 for a plain string, 1 for a strong buzz.
export function jawari(frequency, seconds, sampleRate, { depth = 1, overtones = 34, attack = 0.001 } = {}) {
  const length = Math.round(seconds * sampleRate);
  const samples = new Float32Array(length);
  const count = Math.min(overtones, Math.floor(sampleRate * 0.42 / frequency));
  for (let number = 1; number <= count; number += 1) {
    // Slightly stretched overtones, as on a real metal string.
    const angle = 2 * Math.PI * frequency * number * Math.sqrt(1 + 0.00004 * number * number) / sampleRate;
    const plain = 0.9 / number ** 1.15 * Math.abs(Math.sin(Math.PI * number * 0.13) * 1.1 + 0.12);
    const wake = 0.9 * seconds * 0.42 / number ** 0.55;
    const width = wake * 0.75 + 0.03;
    const decay = seconds / (2.6 + number * 0.16);
    const turn = 2 * Math.cos(angle);
    let before = Math.sin(-angle + number);
    let now = Math.sin(number);
    const block = 64;
    let level = 0;
    for (let start = 0; start < length; start += block) {
      const at = (start + block) / sampleRate;
      const buzz = depth * 0.34 / number ** 0.35 * Math.exp(-(((at - wake) / width) ** 2));
      const next = (plain + buzz) * Math.exp(-at / decay) * Math.min(1, at / attack);
      const step = (next - level) / block;
      const end = Math.min(length, start + block);
      for (let index = start; index < end; index += 1) {
        level += step;
        samples[index] += now * level;
        [before, now] = [now, turn * now - before];
      }
    }
  }
  // The click of the plectrum, and an end without a step.
  let click = 0;
  for (let index = 0; index < sampleRate * 0.012; index += 1) {
    click += ((Math.random() * 2 - 1) - click) * 0.5;
    samples[index] += click * 0.5 * depth * (1 - index / (sampleRate * 0.012)) ** 2;
  }
  const tail = Math.round(length * 0.12);
  let peak = 0.001;
  for (let index = 0; index < length; index += 1) {
    if (index > length - tail) samples[index] *= (length - index) / tail;
    peak = Math.max(peak, Math.abs(samples[index]));
  }
  for (let index = 0; index < length; index += 1) samples[index] /= peak;
  return samples;
}
