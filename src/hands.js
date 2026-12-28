// Decides which tracked hand is the left one. Pure functions, tested in tests/hands.test.mjs.

const other = (id) => id === "left" ? "right" : "left";

// detections: [{ label, score, wrist }]. wrists: the body tracker's { left, right } wrists, or null.
// The body tracker knows left from right by anatomy, so it wins over the hand tracker's guess when it can tell.
// before: the same hands in the last picture, [{ id, wrist, doubt, reach }]. reach is how far a hand can move in one frame.
// A hand cannot jump across the picture between two frames,
// so while the body tracker cannot tell, a hand keeps its side even if the hand tracker changes its mind for a moment.
// flipVotes remembers whether the hand tracker has been labelling this camera the wrong way round.
export function labelHands(detections, wrists, flipVotes = 0, before = []) {
  let votes = flipVotes;
  const gap = wrists?.left && wrists?.right ? Math.hypot(wrists.left.x - wrists.right.x, wrists.left.y - wrists.right.y) : 0;
  const hands = detections.map(({ label, score, wrist }) => {
    let id = flipVotes > 0 ? other(label) : label;
    let sure = false;
    if (gap) {
      const toLeft = Math.hypot(wrist.x - wrists.left.x, wrist.y - wrists.left.y);
      const toRight = Math.hypot(wrist.x - wrists.right.x, wrist.y - wrists.right.y);
      if (Math.abs(toLeft - toRight) > gap * 0.4) {
        id = toLeft < toRight ? "left" : "right";
        sure = true;
        votes = Math.max(-30, Math.min(30, votes + (id === label ? -1 : 1)));
      }
    }
    return { id, sure, score, wrist, doubt: 0 };
  });
  // Two hands can never share a side: the less certain one takes the free side.
  if (hands.length === 2 && hands[0].id === hands[1].id) {
    const weaker = hands[0].sure !== hands[1].sure ? (hands[0].sure ? 1 : 0) : hands[0].score >= hands[1].score ? 1 : 0;
    hands[weaker].id = other(hands[weaker].id);
  }
  keepSides(hands, before);
  return { ids: hands.map(({ id }) => id), doubts: hands.map(({ doubt }) => doubt), flipVotes: votes };
}

const longestDoubt = 15;

function keepSides(hands, before) {
  if (!hands.length || !before.length || hands.some(({ sure }) => sure)) return;
  const distance = (hand, id) => {
    const known = before.find((old) => old.id === id);
    return known ? Math.hypot(hand.wrist.x - known.wrist.x, hand.wrist.y - known.wrist.y) : Infinity;
  };
  const kept = hands.reduce((sum, hand) => sum + distance(hand, hand.id), 0);
  const swapped = hands.reduce((sum, hand) => sum + distance(hand, other(hand.id)), 0);
  // One hand near where a different one was: only trust it if the hand clearly is that one.
  if (!(swapped < kept * 0.5) || (kept === Infinity && swapped > before[0].reach)) return;
  const doubt = Math.max(0, ...before.map((old) => old.doubt ?? 0)) + 1;
  // If the hand tracker insists for half a second, it is right and the first guess was wrong.
  if (doubt > longestDoubt) return;
  for (const hand of hands) Object.assign(hand, { id: other(hand.id), doubt });
}

// Follows a point smoothly: slow movement is steadied, fast movement passes almost untouched.
// smoothing is 0 (raw) to 1 (steadiest); unit is the size of one tuned pixel; elapsed keeps the feel equal at any camera rate.
export function smoothPoint(previous, current, { smoothing = 0.5, unit = 1, elapsed = 33 } = {}) {
  if (!previous) return current;
  const movement = Math.hypot(current.x - previous.x, current.y - previous.y) / unit;
  const base = 0.9 - smoothing * 0.84;
  const perStep = Math.min(0.9, base + movement / 34);
  const follow = 1 - (1 - perStep) ** (Math.max(8, Math.min(66, elapsed)) / 16.7);
  return { x: previous.x + (current.x - previous.x) * follow, y: previous.y + (current.y - previous.y) * follow };
}

// Adaptive One-Euro filter for rock-steady holds and ultra-low-latency fast strums/strikes.
const alphaForCutoff = (cutoff, dt) => 1 / (1 + (1 / (2 * Math.PI * Math.max(0.05, cutoff))) / Math.max(0.001, dt));

export function createOneEuro(minCutoff = 1.6, beta = 0.045, dCutoff = 1.0) {
  return { minCutoff, beta, dCutoff, x: null, dx: 0, at: null };
}

export function stepOneEuro(filter, value, nowMs, smoothing = 0.5) {
  if (!Number.isFinite(value)) return filter.x ?? 0;
  if (filter.x === null || filter.at === null || nowMs - filter.at > 280) {
    filter.x = value;
    filter.dx = 0;
    filter.at = nowMs;
    return value;
  }
  const dt = Math.max(0.004, Math.min(0.12, (nowMs - filter.at) / 1000));
  const rawDx = (value - filter.x) / dt;
  const aD = alphaForCutoff(filter.dCutoff, dt);
  filter.dx += (rawDx - filter.dx) * aD;
  // Tie user's Smoothing slider (0..1) cleanly into the One-Euro cutoff curve.
  const loosen = 1.85 - Math.max(0, Math.min(1, smoothing)) * 1.3;
  const cutoff = filter.minCutoff * loosen + filter.beta * loosen * Math.abs(filter.dx);
  const aX = alphaForCutoff(cutoff, dt);
  filter.x += (value - filter.x) * aX;
  filter.at = nowMs;
  return filter.x;
}

export function createOneEuro2D(minCutoff = 1.75, beta = 0.052, dCutoff = 1.0) {
  return { x: createOneEuro(minCutoff, beta, dCutoff), y: createOneEuro(minCutoff, beta, dCutoff) };
}

export function stepOneEuro2D(filter, point, nowMs, smoothing = 0.5) {
  return {
    x: stepOneEuro(filter.x, point.x, nowMs, smoothing),
    y: stepOneEuro(filter.y, point.y, nowMs, smoothing),
  };
}
