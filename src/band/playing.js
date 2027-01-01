// How musicians move while they play. Pure numbers, tested in tests/playing.test.mjs. Times are milliseconds.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const ease = (share) => share * share * (3 - 2 * share);

// A stick: it is lifted before the note, falls faster and faster onto it, and jumps back. 0 touches the drum, 1 is up high.
export function stickLift(now, last, next) {
  const rest = 0.34;
  const since = now - last;
  const after = since < 0 ? 0 : since < 90 ? rest * Math.sin(since / 90 * Math.PI / 2) : rest;
  if (next === null) return after;
  const left = next - now;
  if (left <= 0) return 0;
  const lead = clamp(next - last, 150, 340);
  if (left > lead) return after;
  const share = 1 - left / lead;
  const top = clamp((next - last) / 420, 0.4, 1);
  return share < 0.6 ? after + (top - after) * ease(share / 0.6) : top * (1 - ((share - 0.6) / 0.4) ** 2);
}

// A strum: the hand crosses the strings exactly on the note. 1 is above the strings, -1 below them.
export function strumPlace(now, last, next, down) {
  const from = down ? -1 : 1;
  const crossed = clamp((now - last) / 85, 0, 1);
  const here = from * Math.sin(crossed * Math.PI / 2);
  const side = next === null ? 1 : next.down ? 1 : -1;
  const time = next === null ? Infinity : next.at - now;
  if (next !== null && time < 85) return side * Math.sin(clamp(time / 85, 0, 1) * Math.PI / 2);
  // Back to where the next one starts, in time for it.
  const span = next === null ? 380 : Math.max(60, next.at - last - 170);
  const back = ease(clamp((now - last - 85) / span, 0, 1));
  return here + (side - here) * back;
}

// Which finger takes a key, and where the hand has to be for it. Fingers cover five white keys, thumb first. The hand moves only when it must.
export function reachKey(hand, key, isRight) {
  const place = (midi) => Math.floor(midi / 12) * 7 + [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6][midi % 12];
  const at = place(key);
  let base = hand ?? at - 2;
  if (at < base - 0.5) base = at;
  else if (at > base + 4.5) base = at - 4;
  const step = clamp(Math.round(at - base), 0, 4);
  return { hand: base, finger: isRight ? step : 4 - step, place: at };
}

// Finds the pulse from the backbeat, or is told where a beat lies, so heads nod in time at any speed.
export class Pulse {
  constructor(period = 600) { this.period = period; this.at = 0; this.count = 0; }
  // A beat lies here. Beats go on counting, so a slow sway never jumps.
  mark(at) { this.count = Math.round(this.beats(at)); this.at = at; }
  snare(now) {
    const gap = (now - this.last) / 2;
    this.mark(now);
    if (gap > 300 && gap < 1600) this.period = gap;
    this.last = now;
  }
  // 0 is on the beat, going up to 1 at the next one.
  phase(now) { return (((now - this.at) / this.period) % 1 + 1) % 1; }
  beats(now) { return this.count + (now - this.at) / this.period; }
}
