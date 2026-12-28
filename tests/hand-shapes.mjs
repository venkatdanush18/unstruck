// Builds simple 21-point hands (0-1 camera coordinates, fingers pointing up) for tests.
export function makeHand(raised, thumb = "tucked") {
  const hand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7, z: 0 }));
  const place = (index, x, y) => { hand[index] = { x: 0.5 + x, y: 0.7 + y, z: 0 }; };
  place(1, -0.03, -0.02);
  place(2, -0.05, -0.05);
  if (thumb === "up") { place(3, -0.05, -0.12); place(4, -0.05, -0.2); }
  else if (thumb === "out") { place(3, -0.08, -0.08); place(4, -0.11, -0.1); }
  else { place(3, -0.06, -0.07); place(4, -0.02, -0.07); }
  [-0.045, -0.015, 0.015, 0.045].forEach((x, finger) => {
    const base = 5 + finger * 4;
    place(base, x, -0.1);
    const heights = raised[finger] ? [-0.15, -0.18, -0.21] : [-0.14, -0.11, -0.08];
    heights.forEach((y, joint) => place(base + 1 + joint, raised[finger] ? x * (1.1 + joint * 0.1) : x, y));
  });
  return hand;
}
