// Pure line and point geometry used for plucking and strumming.

export function pointSegmentDistance(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const denom = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / denom));
  const x = start.x + dx * t;
  const y = start.y + dy * t;
  return { distance: Math.hypot(point.x - x, point.y - y), t };
}

export function segmentCrossing(previous, current, start, end) {
  const movement = { x: current.x - previous.x, y: current.y - previous.y };
  const stringDirection = { x: end.x - start.x, y: end.y - start.y };
  const cross = (a, b) => a.x * b.y - a.y * b.x;
  const denominator = cross(movement, stringDirection);
  if (Math.abs(denominator) > 0.0001) {
    const fromPrevious = { x: start.x - previous.x, y: start.y - previous.y };
    const movementT = cross(fromPrevious, stringDirection) / denominator;
    const stringT = cross(fromPrevious, movement) / denominator;
    if (movementT >= 0 && movementT <= 1 && stringT >= 0 && stringT <= 1) return { movementT, stringT };
  }
  return null;
}

export function stringCrossing(previous, current, start, end) {
  return segmentCrossing(previous, current, start, end)?.stringT ?? null;
}

// Rotation (counter-clockwise, y pointing up) that turns an upright guitar so its neck points from the body to the fretting hand.
export function neckAngle(body, neck) {
  return Math.atan2(body.x - neck.x, neck.y - body.y);
}

// The nearest place on any of the boxes ({ point, left, right, top, bottom }, or { point, radius, height } for drums), or null when none is within reach.
export function nearestEdge(point, targets, reach) {
  let best = null;
  for (const target of targets) {
    const [left, right, top, bottom] = target.left === undefined
      ? [target.point.x - target.radius, target.point.x + target.radius, target.point.y - target.height, target.point.y + target.height]
      : [target.left, target.right, target.top, target.bottom];
    const place = { x: Math.max(left, Math.min(right, point.x)), y: Math.max(top, Math.min(bottom, point.y)) };
    const distance = Math.hypot(place.x - point.x, place.y - point.y);
    if (distance <= reach && (!best || distance < best.distance)) best = { ...place, distance, target };
  }
  return best;
}
