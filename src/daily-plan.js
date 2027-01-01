// Daily practice: five rounds for single fingers, and what they say about every finger. Pure functions, tested in tests/daily.test.mjs.
// Fingers are numbered 0 to 9: the left hand from thumb to little finger, then the right hand.
export const rounds = 5;
const kept = 60;
const names = ["thumb", "index finger", "middle finger", "ring finger", "little finger"];
export const nameOfFinger = (id) => `${id < 5 ? "left" : "right"} ${names[id % 5]}`;
const left = (...fingers) => fingers;
const right = (...fingers) => fingers.map((finger) => finger + 5);

export function cleanDays(text) {
  try {
    const days = JSON.parse(text);
    return Array.isArray(days) ? days.filter((day) => typeof day?.day === "string" && Number.isFinite(day.pace) && Array.isArray(day.fingers) && day.fingers.length === 10 && day.fingers.every((pair) => Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite))).slice(-kept) : [];
  } catch { return []; }
}
const shareOf = ([points, asked]) => asked ? points / asked : null;
const sum = (pairs) => pairs.reduce(([a, b], [points, asked]) => [a + points, b + asked], [0, 0]);

// How good every finger was in the last few practices, 0 to 1. Null when it has not been asked yet.
export const lately = (days, count = 3) => Array.from({ length: 10 }, (_, finger) => shareOf(sum(days.slice(-count).map(({ fingers }) => fingers[finger]))));

export function weakest(days) {
  const shares = lately(days);
  // Without a history it is the ring fingers, as for nearly everybody.
  return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort((a, b) => (shares[a] ?? (a % 5 === 3 ? 0.4 : 0.6)) - (shares[b] ?? (b % 5 === 3 ? 0.4 : 0.6))).slice(0, 2);
}

// Seconds from one tap to the next. A good day makes the next one a little faster, a hard day a little slower.
export function paceFor(days) {
  const last = days.at(-1);
  if (!last) return 1;
  const share = shareOf(sum(last.fingers)) ?? 0;
  return Math.max(0.5, Math.min(1.2, last.pace * (share >= 0.8 ? 0.94 : share < 0.5 ? 1.08 : 1)));
}

// Five rounds of about 50 seconds. Each: { title, says, pace, steps: [{ beat, length, id }] }, one tap on every beat.
export function planFor(days, seconds = 48) {
  const pace = paceFor(days);
  const [first, second] = weakest(days);
  const beside = (finger) => finger % 5 === 0 ? finger + 1 : finger - 1;
  const weak = [first, beside(first), first, beside(first), second, beside(second), second, beside(second)];
  return [
    { title: "Right hand, one by one", says: "From the thumb to the little finger and back.", order: right(0, 1, 2, 3, 4, 3, 2, 1) },
    { title: "Left hand, one by one", says: "The same with the left hand.", order: left(0, 1, 2, 3, 4, 3, 2, 1) },
    { title: "Skipping a finger", says: "Keep the other fingers still.", order: [...right(0, 2, 1, 3, 2, 4, 3, 1), ...left(0, 2, 1, 3, 2, 4, 3, 1)] },
    { title: "Extra time for two fingers", says: `Your ${nameOfFinger(first)} and your ${nameOfFinger(second)}.`, order: weak },
    { title: "Both hands", says: "Right and left take turns.", order: [5, 0, 6, 1, 7, 2, 8, 3, 9, 4, 8, 3, 7, 2, 6, 1] },
  ].map(({ title, says, order }, index) => {
    const own = pace * (index === 4 ? 0.9 : 1);
    return { title, says, pace: own, steps: Array.from({ length: Math.round(seconds / own) }, (_, beat) => ({ beat, length: 1, id: order[beat % order.length] })) };
  });
}

// One judged round as points and tries per finger. Slightly early or late is most of a point, as in a song.
export function pointsOf(notes) {
  const fingers = Array.from({ length: 10 }, () => [0, 0]);
  for (const { id, verdict, tries } of notes) {
    if (!verdict) continue;
    fingers[id][1] += 1;
    fingers[id][0] += Math.max(0, (verdict === "good" ? 1 : verdict === "missed" ? 0 : 0.7) - (tries ? 0.25 : 0));
  }
  return fingers;
}
export const addPoints = (one, other) => one.map(([points, asked], finger) => [points + other[finger][0], asked + other[finger][1]]);

export const dayOf = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
// A second practice on one day replaces the first only when it has more in it.
export function withDay(days, entry) {
  const asked = ({ fingers }) => sum(fingers)[1];
  const same = days.find(({ day }) => day === entry.day);
  return same && asked(same) > asked(entry) ? days : [...days.filter(({ day }) => day !== entry.day), entry].slice(-kept);
}

// Days in a row, up to today or yesterday.
export function streakOf(days, today) {
  const had = new Set(days.map(({ day }) => day));
  const at = new Date(today);
  if (!had.has(dayOf(at))) at.setDate(at.getDate() - 1);
  let count = 0;
  while (had.has(dayOf(at))) { count += 1; at.setDate(at.getDate() - 1); }
  return count;
}

// Every finger today against the practices before, and the one that grew the most.
export function compare(days, entry) {
  const before = lately(days.filter(({ day }) => day !== entry.day));
  const fingers = entry.fingers.map((pair, finger) => {
    const now = shareOf(pair);
    return { finger, now, before: before[finger], gain: now === null || before[finger] === null ? null : now - before[finger] };
  });
  const best = fingers.filter(({ gain }) => gain !== null).sort((a, b) => b.gain - a.gain)[0];
  return { fingers, best: best?.gain >= 0.03 ? best : null, next: weakest(withDay(days, entry))[0] };
}
