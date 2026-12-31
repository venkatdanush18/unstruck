// One finger for one sound. A finger that moves by itself plays its own string or drum, wherever the hand is.
// A hand that moves as a whole strums or strikes instead (play.js). Pure functions, tested in tests/fingers.test.mjs.

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));

// Fingers: 0 thumb, 1 index, 2 middle, 3 ring, 4 little finger. How far a fingertip has to move, in hand sizes.
export const pluckTravel = 0.2;
// The ring and little finger cannot move as far as the others, so they need less.
const reachOf = [1, 1, 1, 0.86, 0.74];
// How big one player's taps are, compared with the usual ones: 1 for every finger until the hand has been fitted.
export const usualFit = () => [1, 1, 1, 1, 1];
export const cleanFit = (fit) => Array.isArray(fit) && fit.length === 5 && fit.every(Number.isFinite) ? fit.map((value) => clamp(value, 0.65, 1.5)) : usualFit();

export const fingerDrums = {
  right: ["kick", "snare", "hat", "tom", "cymbal"],
  left: ["kick", "snare", "hat", "floor", "cymbal"],
};

// The string of every finger, as in classical guitar: the thumb has the bass note, the next fingers the highest strings.
// notes: the note of every string, or null for a silent one. nearest: the string closest to the thumb, for free frets.
export function fingerStrings(notes, nearest = null) {
  const sounding = notes.flatMap((note, index) => note === null ? [] : [index]);
  if (!sounding.length) return [null, null, null, null, null];
  if (notes.length === 4) return [0, 1, 2, 3, null].map((index) => index === null || notes[index] === null ? null : index);
  const thumb = nearest !== null && nearest < notes.length - 3 && notes[nearest] !== null ? nearest : sounding[0];
  const rest = sounding.filter((index) => index > thumb).slice(-3);
  return [thumb, rest[0] ?? null, rest[1] ?? null, rest[2] ?? null, null];
}

export const newFingers = () => ({ rest: null, trail: [], latched: [null, null, null, null, null], near: [0, 0, 0, 0, 0], depth: [0, 0, 0, 0, 0], shake: 0.02, at: -Infinity });

// Follows one hand. Returns { played: [{ finger, force }], together }: the fingers that just played, or that all came down as one.
// fit: usualFit(), or the one the player's own taps gave.
// memory: newFingers(), kept between pictures. hand: tips, palm, wrist and palmSpan in pixels, closedFist.
let playerFit = usualFit();
export const useFit = (fit) => { playerFit = cleanFit(fit); };
export function readFingers(memory, tracked, now, fit = playerFit) {
  const hand = tracked.raw ? { ...tracked, ...tracked.raw } : tracked;
  const quiet = { played: [], together: false };
  if (memory.at === now) return quiet;
  const size = Math.max(1, hand.palmSpan, Math.hypot(hand.wrist.x - hand.palm.x, hand.wrist.y - hand.palm.y) * 0.85);
  // Where each fingertip is, seen from the palm: how far out, and how far down.
  const seen = hand.fingertips.map((tip) => {
    const [x, y] = [(tip.x - hand.palm.x) / size, (tip.y - hand.palm.y) / size];
    return { out: Math.hypot(x, y), y };
  });
  if (now - memory.at > 260 || !memory.rest) Object.assign(memory, newFingers(), { rest: seen.map((place) => ({ ...place })), places: seen, at: now - 33 });
  const elapsed = clamp(now - memory.at, 8, 120);
  // The same light smoothing for every finger takes out the camera's tremble.
  const fresh = 1 - Math.exp(-elapsed / 30);
  const places = memory.places = seen.map((place, finger) => ({ out: memory.places[finger].out + (place.out - memory.places[finger].out) * fresh, y: memory.places[finger].y + (place.y - memory.places[finger].y) * fresh }));
  // A trembling picture asks for a clearer movement. The steadier the camera, the lighter the touch.
  const residue = seen.map((place, finger) => Math.abs(place.out - places[finger].out)).sort((a, b) => a - b)[2];
  memory.shake += (Math.min(0.12, residue) - memory.shake) * 0.06;
  const tremble = Math.max(0, memory.shake - 0.012) * 4.5;
  // However small the player's taps are, a tap always has to be clearly bigger than the tremble of the picture.
  const travels = reachOf.map((share, finger) => Math.max(pluckTravel * share * fit[finger] + tremble, memory.shake * 13));
  memory.at = now;
  memory.trail.push({ palm: hand.palm, places, at: now });
  while (memory.trail.length > 2 && now - memory.trail[0].at > 110) memory.trail.shift();
  const first = memory.trail[0];
  const pace = memory.trail.length > 1 ? Math.hypot(hand.palm.x - first.palm.x, hand.palm.y - first.palm.y) / size / Math.max(16, now - first.at) * 1000 : 0;
  const before = memory.trail.at(-2)?.places ?? places;

  // While the whole hand travels, its fingers only follow. They start fresh once it is still.
  if (hand.closedFist || pace > 2.6) {
    memory.rest = places.map((place) => ({ ...place }));
    memory.near.fill(0);
    memory.movedAt = now;
    return quiet;
  }
  // From here on a drop of 1 is a full tap of that finger.
  const drops = places.map((place, finger) => {
    const rest = memory.rest[finger];
    const drop = Math.max(rest.out - place.out, place.y - rest.y, 0);
    // Resting places follow a lifted finger at once and a sinking one slowly, so a finger may hang anywhere.
    const follow = (value) => 1 - Math.exp(-elapsed / value);
    rest.out += (place.out - rest.out) * follow(place.out > rest.out ? 80 : 520);
    rest.y += (place.y - rest.y) * follow(place.y < rest.y ? 80 : 520);
    memory.depth[finger] = drop;
    return drop / travels[finger];
  });
  const speeds = places.map((place, finger) => Math.max(before[finger].out - place.out, place.y - before[finger].y) / elapsed * 1000);
  memory.latched.forEach((latch, finger) => {
    if (!latch) return;
    const place = places[finger];
    latch.out = Math.min(latch.out, place.out);
    latch.y = Math.max(latch.y, place.y);
    // It has to come back up before it can play again.
    if (place.out - latch.out > 0.13 || latch.y - place.y > 0.13) {
      memory.latched[finger] = null;
      memory.rest[finger] = { ...place };
      drops[finger] = 0;
    }
  });
  const usable = (finger) => !memory.latched[finger] && memory.rest[finger].out > (finger ? 0.5 : 0.3);
  drops.forEach((drop, finger) => { memory.near[finger] = memory.latched[finger] ? 1 : usable(finger) ? clamp(drop) : 0; });
  if (now - (memory.movedAt ?? -Infinity) < 120) return quiet;

  const ready = [0, 1, 2, 3, 4].filter((finger) => usable(finger) && drops[finger] > 1 && speeds[finger] > 0.9 * Math.min(1, fit[finger]));
  if (!ready.length) return quiet;
  const strongest = Math.max(...ready.map((finger) => drops[finger]));
  const moving = [1, 2, 3, 4].filter((finger) => drops[finger] > strongest * 0.6);
  const together = moving.length >= 3;
  // Neighbors always move along a little. Only fingers that really moved as far play too.
  // One that is almost there comes along, so two fingers meant together sound together.
  const played = [0, 1, 2, 3, 4].filter((finger) => usable(finger) && drops[finger] > Math.max(0.68, strongest * 0.72) && speeds[finger] > 0.9 * Math.min(1, fit[finger])).map((finger) => ({ finger, force: clamp(0.5 + speeds[finger] / 14, 0.5, 1.2) }));
  for (const { finger } of played) {
    memory.latched[finger] = { ...places[finger] };
    memory.near[finger] = 1;
  }
  for (const finger of [1, 2, 3, 4]) {
    if (memory.latched[finger] || !played.some((other) => other.finger && Math.abs(other.finger - finger) === 1)) continue;
    memory.rest[finger] = { ...places[finger] };
    memory.near[finger] = 0;
  }
  return { played, together };
}

// Learns how far one player's fingers move in a tap. Feed it every picture of one hand while the player taps the asked finger.
// Returns the taps counted so far for that finger. fit() gives the result; a finger that was skipped keeps the most careful setting.
export function createFit(taps = 3) {
  const memory = newFingers();
  const lowest = [0.65, 0.65, 0.65, 0.65, 0.65];
  const found = lowest.map(() => []);
  let peak = 0;
  let below = true;
  return {
    taps,
    add(finger, hand, now) {
      readFingers(memory, hand, now, lowest);
      const depth = memory.depth[finger];
      const others = Math.max(...memory.depth.map((value, other) => Math.abs(other - finger) > 1 && other ? value : 0));
      const least = Math.max(0.1, memory.shake * 9);
      if (below && depth > least && depth > others * 1.4) { below = false; peak = depth; }
      else if (!below) {
        peak = Math.max(peak, depth);
        if (depth < peak * 0.45) { found[finger].push(peak); below = true; }
      }
      return found[finger].length;
    },
    fit: () => cleanFit(found.map((peaks, finger) => {
      if (!peaks.length) return lowest[finger];
      const usual = [...peaks].sort((a, b) => a - b)[Math.floor((peaks.length - 1) / 2)];
      // A note sounds a little before the middle of the way down, so also a lazier tap counts.
      return Math.min(1.1, usual * 0.42 / (pluckTravel * reachOf[finger]));
    })),
  };
}
