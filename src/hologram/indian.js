// Dholak, tabla, sitar and harmonium, part by part. Built like the instruments in models.js, with the same rule:
// playable places (strokes, strings, keys) are exact, because play.js aims at them.
import * as THREE from "../../vendor/three/three.module.js";
import { addKeyboard } from "./models.js";
import { ball, box, cable, circle, hoop, Kit, plate, rod, roundedRect, turned } from "./kit.js";

const quarter = Math.PI / 2;
const facing = [quarter, 0, 0];
const range = (count, build) => Array.from({ length: count }, (_, index) => build(index));

const spotOf = ({ at, turn }, point) => new THREE.Vector3(...point).applyEuler(new THREE.Euler(...turn)).add(new THREE.Vector3(...at)).toArray();

// A barrel along a bent line. radiusAt(share) says how thick it is from one end (0) to the other (1).
function shell(points, radiusAt, sides = 44) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const steps = 26;
  const positions = [];
  const index = [];
  // A frame that never twists: "up" is always the same direction.
  const spot = (share, angle, grow = 1) => {
    const middle = curve.getPointAt(share);
    const along = curve.getTangentAt(share);
    const side = new THREE.Vector3(0, 1, 0);
    const other = new THREE.Vector3().crossVectors(along, side).normalize();
    return middle.addScaledVector(side, Math.cos(angle) * radiusAt(share) * grow).addScaledVector(other, Math.sin(angle) * radiusAt(share) * grow);
  };
  for (let step = 0; step <= steps; step += 1) for (let turn = 0; turn <= sides; turn += 1) positions.push(...spot(step / steps, turn / sides * Math.PI * 2).toArray());
  for (let step = 0; step < steps; step += 1) for (let turn = 0; turn < sides; turn += 1) {
    const at = step * (sides + 1) + turn;
    index.push(at, at + sides + 1, at + 1, at + 1, at + sides + 1, at + sides + 2);
  }
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return { geometry, spot: (share, angle, grow) => spot(share, angle, grow).toArray() };
}

// A drum head in its own frame, z up. pads: the strokes on it, each its own playable part.
function head(kit, frame, { radius, spot, spotAt = [0, 0], pads, ids }) {
  kit.frame(frame, () => {
    const move = [0, 0, -0.045];
    // The braided leather ring that holds the skin.
    kit.add(hoop(radius * 1.03, 0.05, 72), { tone: 1, lineTone: 0.2, edges: 80 });
    range(48, (index) => index / 48 * Math.PI * 2).forEach((angle) => kit.wire([[Math.cos(angle) * radius * 1.075, Math.sin(angle) * radius * 1.075, -0.03], [Math.cos(angle + 0.09) * radius * 0.99, Math.sin(angle + 0.09) * radius * 0.99, 0.04]], { tone: 0.1 }));
    kit.add(rod(radius, 0.014, 64), { at: [0, 0, 0], turn: facing, tone: 1, lineTone: 0.2, edges: 60 });
    // The second skin around the edge (kinar).
    kit.add(new THREE.RingGeometry(radius * 0.8, radius * 0.985, 64), { at: [0, 0, 0.012], tone: 0.55, edges: false });
    kit.wire(circle(radius * 0.8, 0.016), { closed: true, tone: 0 });
    // The black spot of iron paste (syahi), laid on in rings.
    if (spot) {
      kit.add(rod(spot, 0.02, 48), { at: [...spotAt, 0.016], turn: facing, tone: 0, lineTone: 0.8, edges: 60 });
      [0.78, 0.55, 0.32].forEach((share) => kit.wire(circle(spot * share, 0.03, 40).map(([x, y, z]) => [x + spotAt[0], y + spotAt[1], z]), { closed: true, tone: 0.5 }));
    }
    pads.forEach(({ id, radius: size, at }) => {
      const part = ids.indexOf(id) + 1;
      kit.add(rod(size * 0.8, 0.008, 40), { at: [...at, 0.03], turn: facing, tone: spot && Math.hypot(at[0] - spotAt[0], at[1] - spotAt[1]) < spot * 0.7 ? 0.1 : 0.9, id: part, move, edges: false });
      [0.8, 0.72].forEach((share) => kit.wire(circle(size * share, 0.042, 48).map(([x, y, z]) => [x + at[0], y + at[1], z]), { closed: true, tone: 0.2, id: part, move }));
    });
  });
}
const padPlaces = (frame, pads, squeeze) => pads.map(({ id, radius, at }) => ({ id, position: spotOf(frame, [...at, 0.05]), radius: radius * squeeze[0], flat: squeeze[1] / squeeze[0] }));

export function buildDholak() {
  const kit = new Kit();
  const ids = ["ge", "ke", "na", "te"];
  // The strokes of a hand lie side by side, so a hand coming down on one does not pass over the other.
  // It lies across the lap. Both ends are turned toward the player, so both skins can be seen and aimed at.
  const left = { at: [-1.62, 0.06, 0.62], turn: [-0.12, -0.56, 0] };
  const right = { at: [1.66, 0.06, 0.62], turn: [-0.12, 0.56, 0] };
  const padsLeft = [{ id: "ge", radius: 0.47, at: [0.4, -0.12] }, { id: "ke", radius: 0.4, at: [-0.5, 0.04] }];
  const padsRight = [{ id: "na", radius: 0.36, at: [0.4, 0.04] }, { id: "te", radius: 0.38, at: [-0.33, -0.06] }];
  const ends = [spotOf(left, [0, 0, -0.03]), spotOf(right, [0, 0, -0.03])];
  const barrel = shell([ends[0], spotOf(left, [0, 0, -0.5]), [0, 0.02, -0.34], spotOf(right, [0, 0, -0.5]), ends[1]], (share) => 0.97 - share * 0.17 + Math.sin(share * Math.PI) * 0.3);
  kit.add(barrel.geometry, { tone: 0, edges: false });
  range(9, (index) => 0.05 + index * 0.1125).forEach((share) => kit.wire(range(49, (step) => barrel.spot(share, step / 48 * Math.PI * 2, 1.004)), { tone: 0 }));
  // The rope runs to and fro between the heads, and every pair is pulled together by a metal ring.
  const turns = 14;
  range(turns, (index) => {
    const angle = index / turns * Math.PI * 2;
    const next = (index + 0.5) / turns * Math.PI * 2;
    const after = (index + 1) / turns * Math.PI * 2;
    const line = (from, to, a, b) => range(9, (step) => barrel.spot(from + (to - from) * step / 8, a + (b - a) * step / 8, 1.03));
    kit.add(cable(line(0.02, 0.98, angle, next), 0.027), { tone: 1, edges: false });
    kit.add(cable(line(0.98, 0.02, next, after), 0.027), { tone: 1, edges: false });
    kit.add(ball(0.055, 10), { at: barrel.spot(0.2, angle + (next - angle) * 0.02, 1.04), tone: 1, lineTone: 0, edges: 50 });
  });
  [0.12, 0.36, 0.5, 0.64, 0.88].forEach((share) => kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(range(40, (step) => new THREE.Vector3(...barrel.spot(share, step / 40 * Math.PI * 2, 1.01))), true), 80, share === 0.5 ? 0.05 : 0.024, 6, true), { tone: 1, edges: false }));
  head(kit, left, { radius: 0.97, pads: padsLeft, ids });
  head(kit, right, { radius: 0.8, spot: 0.3, spotAt: [-0.33, -0.06], pads: padsRight, ids });
  // The strap for playing it standing up.
  kit.add(cable([barrel.spot(0.16, 0.2, 1.05), [-0.9, 1.5, -0.3], [0, 1.72, -0.5], [0.9, 1.45, -0.3], barrel.spot(0.84, 0.2, 1.05)], 0.026), { tone: 0.3, edges: false });
  return { parts: kit.build(), data: { ids, pads: [...padPlaces(left, padsLeft, [0.85, 0.99]), ...padPlaces(right, padsRight, [0.85, 0.99])] } };
}

export function buildTabla() {
  const kit = new Kit();
  const ids = ["ge", "ke", "na", "tin", "te"];
  const lean = Math.PI * 0.5 - 0.86;
  const bayan = { at: [-1.24, 0.18, 0.5], turn: [-lean, 0.06, 0] };
  const dayan = { at: [1.26, 0.2, 0.52], turn: [-lean, -0.06, 0] };
  const padsBayan = [{ id: "ge", radius: 0.52, at: [0.3, -0.34] }, { id: "ke", radius: 0.44, at: [-0.34, 0.5] }];
  const padsDayan = [{ id: "na", radius: 0.38, at: [0.46, 0.4] }, { id: "tin", radius: 0.38, at: [-0.44, 0.42] }, { id: "te", radius: 0.4, at: [0, -0.24] }];
  const straps = (radiusAt, depth, count, tone) => range(count, (index) => {
    const [a, b, c] = [index, index + 0.5, index + 1].map((step) => step / count * Math.PI * 2);
    const line = (from, to, start, end) => range(8, (step) => {
      const share = from + (to - from) * step / 7;
      const angle = start + (end - start) * step / 7;
      return [Math.cos(angle) * (radiusAt(share) + 0.025), Math.sin(angle) * (radiusAt(share) + 0.025), -share * depth];
    });
    kit.add(cable(line(0.04, 0.96, a, b), 0.024), { tone, edges: false });
    kit.add(cable(line(0.96, 0.04, b, c), 0.024), { tone, edges: false });
  });
  // Bayan: a round metal kettle.
  kit.frame(bayan, () => {
    const profile = range(16, (index) => index / 15).map((share) => [bowl(share), -share * 1.32]);
    kit.add(turned([...profile, [0.001, -1.36]], 56), { turn: facing, tone: 0, edges: false });
    [0.12, 0.32, 0.52, 0.72, 0.88].forEach((share) => kit.wire(circle(bowl(share) * 1.004, -share * 1.32), { closed: true, tone: share === 0.12 ? 1 : 0.1 }));
    straps(bowl, 1.32, 14, 1);
  });
  // Dayan: a wooden drum, wider at its foot, with round blocks under the straps that tune it.
  const wood = (share) => 0.93 + share * 0.2 - Math.max(0, share - 0.8) * 0.5;
  kit.frame(dayan, () => {
    kit.add(turned([...range(14, (index) => [wood(index / 13), -index / 13 * 1.5]), [0.001, -1.5]], 56), { turn: facing, tone: 0, edges: 50 });
    [0.2, 0.4, 0.6, 0.8].forEach((share) => kit.wire(circle(wood(share) * 1.004, -share * 1.5), { closed: true, tone: 0 }));
    straps(wood, 1.5, 14, 1);
    range(8, (index) => index / 8 * Math.PI * 2 + 0.2).forEach((angle) => {
      const reach = wood(0.5) + 0.1;
      kit.add(rod(0.075, 0.34, 16), { at: [Math.cos(angle) * reach, Math.sin(angle) * reach, -0.75], turn: [0, 0, angle], tone: 1, lineTone: 0 });
    });
  });
  head(kit, bayan, { radius: 1.14, spot: 0.4, spotAt: [0.3, -0.34], pads: padsBayan, ids });
  head(kit, dayan, { radius: 0.93, spot: 0.42, spotAt: [0, -0.1], pads: padsDayan, ids });
  // The cloth rings they stand on.
  for (const [frame, depth, size] of [[bayan, 1.3, 0.72], [dayan, 1.5, 0.98]]) kit.frame(frame, () => {
    kit.add(new THREE.TorusGeometry(size, 0.17, 12, 48), { at: [0, 0, -depth], tone: 0, edges: false });
    range(30, (index) => index / 30 * Math.PI * 2).forEach((angle) => kit.wire(range(13, (step) => {
      const around = step / 12 * Math.PI * 2;
      const reach = size + Math.cos(around) * 0.175;
      return [Math.cos(angle + step * 0.02) * reach, Math.sin(angle + step * 0.02) * reach, -depth + Math.sin(around) * 0.175];
    }), { tone: index30(angle) }));
  });
  const tall = Math.cos(lean);
  return { parts: kit.build(), data: { ids, pads: [...padPlaces(bayan, padsBayan, [1, tall]), ...padPlaces(dayan, padsDayan, [1, tall])] } };
}
const bowl = (share) => 1.14 + Math.sin(share * 2.5) * 0.12 - share ** 2.6 * 0.62;
const index30 = (angle) => (Math.round(angle * 30 / (Math.PI * 2)) % 3 ? 0.1 : 0.8);

export function buildSitar() {
  const kit = new Kit();
  const topY = 2.56;
  const bottomY = -1.26;
  // The drone string is on the thumb's side. The tune string has room beside it, where the finger pulls it across the fret.
  const stringXs = [0.17, 0.06, -0.03, -0.12];
  const gourd = [0, -1.12, 0.02];
  // The gourd (tumba), with its flat wooden front (tabli).
  kit.add(turned(range(14, (index) => index / 13 * quarter).map((down) => [Math.max(0.001, Math.cos(down) * 0.98), Math.sin(down) * 0.86]), 56), { at: gourd, turn: [-quarter, 0, 0], tone: 0, edges: false });
  range(9, (index) => index / 9 * Math.PI).forEach((angle) => kit.wire(range(33, (step) => {
    const down = step / 32 * Math.PI * 2;
    return [Math.sin(down) * Math.cos(angle) * 0.985, gourd[1] + Math.cos(down) * 0.965, gourd[2] - Math.abs(Math.sin(down)) * Math.sin(angle) * 0.865];
  }), { tone: 0 }));
  kit.add(rod(0.93, 0.08, 64), { at: [0, -1.12, 0.03], turn: facing, tone: 1, lineTone: 0, edges: 50 });
  [0.9, 0.84, 0.6, 0.56].forEach((radius) => kit.wire(circle(radius, 0.08).map(([x, y, z]) => [x, y - 1.12, z]), { closed: true, tone: 0 }));
  kit.add(new THREE.TorusGeometry(0.925, 0.03, 8, 72), { at: [0, -1.12, 0.06], tone: 1, edges: false });
  // Carved leaves where the neck grows out of the gourd, and a flower on the front.
  range(7, (index) => (index - 3) * 0.3).forEach((angle) => {
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0);
    leaf.quadraticCurveTo(0.1, 0.18, 0, 0.42);
    leaf.quadraticCurveTo(-0.1, 0.18, 0, 0);
    kit.add(plate(leaf, 0.012, 0.004, 8), { at: [Math.sin(angle) * 0.22, -0.52 - Math.cos(angle) * 0.02, 0.075], turn: [0, 0, Math.PI - angle], tone: 0, lineTone: 1 });
  });
  range(10, (index) => index / 10 * Math.PI * 2).forEach((angle) => kit.add(ball(0.05, 10), { at: [Math.cos(angle) * 0.72, -1.12 + Math.sin(angle) * 0.72, 0.075], scale: [1, 1, 0.3], tone: 0, edges: false }));

  // The long hollow neck: rounded behind, open in front, with ivory-white edges.
  const neckTop = 3.62;
  const neckLow = -0.42;
  const length = neckTop - neckLow;
  const middle = (neckTop + neckLow) / 2;
  kit.add(new THREE.CylinderGeometry(0.3, 0.34, length, 24, 1, false, quarter, Math.PI), { at: [0, middle, 0.06], scale: [1, 1, 0.95], edges: 60 });
  kit.add(box(0.6, length, 0.03), { at: [0, middle, 0.05] });
  [-0.3, 0.3].forEach((x) => kit.add(box(0.06, length, 0.06), { at: [x, middle, 0.08], tone: 1, lineTone: 0 }));
  range(12, (index) => 0.1 + index * 0.27).forEach((y) => [-0.3, 0.3].forEach((x) => kit.add(box(0.04, 0.02, 0.066), { at: [x, y, 0.08], tone: 0, edges: false })));
  // Curved brass frets, tied on so they can be moved for each raga.
  const fretY = (step) => topY - (topY - bottomY) * (1 - 2 ** (-step / 12));
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20].forEach((step) => {
    const y = fretY(step);
    kit.add(cable(range(9, (index) => { const x = -0.31 + index * 0.0775; return [x, y, 0.1 + 0.075 * (1 - (x / 0.31) ** 2)]; }), 0.014), { tone: 1, edges: false });
    [-0.33, 0.33].forEach((x) => kit.add(ball(0.02, 8), { at: [x, y, 0.08], tone: 0.4, edges: false }));
  });
  // Thirteen thin strings under the frets. They ring along by themselves, and each has a small peg on the side.
  range(13, (index) => index).forEach((index) => {
    const x = -0.16 + index * 0.027;
    const y = 2.2 - index * 0.19;
    kit.wire([[0.24, y, 0.085], [x, y - 0.12, 0.085], [x, -1.04, 0.1]], { tone: 0.6 });
    kit.add(rod(0.016, 0.26, 8), { at: [0.42, y, 0.04], turn: [0, 0, quarter], tone: 0, edges: false });
    kit.add(ball(0.045, 10), { at: [0.57, y, 0.04], scale: [1.1, 0.8, 0.8], tone: 1, lineTone: 0, edges: false });
  });
  // Big pegs: two in front, five on the side.
  [[-0.1, 3.36], [0.1, 3.12]].forEach(([x, y]) => {
    kit.add(rod(0.03, 0.32, 12), { at: [x, y, 0.2], turn: facing, tone: 1 });
    kit.add(turned([[0.03, 0], [0.1, 0.06], [0.115, 0.14], [0.06, 0.2], [0, 0.22]], 18), { at: [x, y, 0.32], turn: facing, tone: 0, lineTone: 1, edges: 40 });
  });
  [3.42, 3.16, 2.9].forEach((y) => {
    kit.add(rod(0.026, 0.34, 10), { at: [0.44, y, 0.05], turn: [0, 0, quarter], tone: 1 });
    kit.add(turned([[0.03, 0], [0.095, 0.05], [0.11, 0.14], [0.05, 0.2], [0, 0.21]], 18), { at: [0.6, y, 0.05], turn: [0, 0, -quarter], tone: 0, lineTone: 1, edges: 40 });
  });
  kit.add(ball(0.17, 18), { at: [0, neckTop + 0.1, 0.02], scale: [1.4, 0.8, 0.9], tone: 0, lineTone: 1, edges: false });
  // The second, smaller gourd behind the head.
  kit.add(ball(0.5, 28), { at: [0, 2.9, -0.62], scale: [1, 0.92, 0.9], tone: 0, edges: false });
  range(4, (index) => index / 4 * Math.PI).forEach((angle) => kit.wire(range(25, (step) => { const a = step / 24 * Math.PI * 2; return [Math.cos(a) * 0.505 * Math.cos(angle), 2.9 + Math.sin(a) * 0.465, -0.62 + Math.cos(a) * 0.455 * Math.sin(angle)]; }), { closed: true, tone: 0.2 }));
  kit.add(rod(0.07, 0.24, 14), { at: [0, 2.9, -0.2], turn: facing, tone: 1 });

  // Bridges. The wide one is flat and slightly curved: that is what makes the sitar buzz.
  kit.add(box(0.58, 0.05, 0.07), { at: [0, topY + 0.02, 0.15], tone: 1 });
  kit.add(box(0.62, 0.17, 0.045), { at: [0.02, bottomY + 0.02, 0.185], tone: 1, lineTone: 0 });
  [-0.2, 0.24].forEach((x) => kit.add(box(0.1, 0.12, 0.1), { at: [x, bottomY + 0.02, 0.12], tone: 0 }));
  kit.add(box(0.4, 0.09, 0.05), { at: [0, -1.04, 0.09], tone: 1, lineTone: 0 });
  stringXs.forEach((x, index) => {
    const radius = [0.0065, 0.012, 0.0105, 0.0095][index];
    const move = [0.045, 0, 0];
    kit.add(new THREE.CylinderGeometry(radius, radius, topY - bottomY, 5, 40), { at: [x, (topY + bottomY) / 2, 0.215], tone: 1, id: index + 1, move, edges: false });
    kit.wire(range(41, (step) => [x, topY + (bottomY - topY) * step / 40, 0.215 + radius]), { tone: 1, id: index + 1, move });
    kit.wire([[x, topY, 0.2], [[0.3, 0.1, -0.1, -0.1][index], [2.9, 3.12, 3.36, 3.36][index], 0.15]], { tone: 1 });
    kit.wire([[x, bottomY, 0.21], [x * 0.6, -1.9, 0.1], [x * 0.3, -2.06, -0.1]], { tone: 1 });
    // A bead that slides under the string for the last bit of tuning.
    kit.add(ball(0.03, 10), { at: [x * 0.84, bottomY - 0.24, 0.16], tone: 1, edges: false });
  });
  kit.add(box(0.26, 0.12, 0.08), { at: [0, -2.05, -0.06], tone: 1, lineTone: 0 });
  return { parts: kit.build(), string: [topY, bottomY], data: { stringXs, topY, bottomY } };
}

export function buildHarmonium() {
  const kit = new Kit();
  const width = 4.55;
  // The wooden case, with a carved edge.
  kit.add(plate(roundedRect(width, 0.46, 0.05), 0.12, 0.02, 6), { at: [0, -1.16, 0.52], tone: 0, lineTone: 0.5 });
  kit.add(plate(roundedRect(width - 0.24, 0.2, 0.03), 0.014, 0.004, 5), { at: [0, -1.16, 0.665], tone: 1, lineTone: 0 });
  range(23, (index) => -2.1 + index * 0.191).forEach((x) => kit.add(rod(0.045, 0.012, 4), { at: [x, -1.16, 0.69], turn: facing, tone: 0, edges: false }));
  [-1, 1].forEach((side) => {
    kit.add(box(0.12, 0.95, 1.25), { at: [side * (width / 2 + 0.06), -0.62, 0.02], tone: 0, lineTone: 0.6 });
    // Brass handle.
    kit.add(cable([[side * (width / 2 + 0.13), -0.42, 0.3], [side * (width / 2 + 0.3), -0.52, 0.2], [side * (width / 2 + 0.3), -0.52, -0.1], [side * (width / 2 + 0.13), -0.42, -0.2]], 0.03), { tone: 1, edges: false });
  });
  // The top board with the grille the sound comes out of.
  const top = { at: [0, 0.42, -0.2], turn: [-0.5, 0, 0] };
  kit.frame(top, () => {
    kit.add(plate(roundedRect(width, 0.66, 0.05), 0.05, 0.015, 6), { tone: 0, lineTone: 0.6 });
    [-1.45, 0, 1.45].forEach((x) => {
      kit.add(plate(roundedRect(1.2, 0.42, 0.06), 0.012, 0.004, 5), { at: [x, 0.02, 0.066], tone: 1, lineTone: 0 });
      range(4, (petal) => petal).forEach((petal) => range(3, (row) => kit.add(new THREE.TorusGeometry(0.085, 0.014, 6, 24), { at: [x - 0.42 + petal * 0.28, 0.13 - row * 0.115, 0.09], tone: 0, edges: false })));
    });
  });
  kit.add(plate(roundedRect(width, 0.24, 0.03), 0.06, 0.01, 5), { at: [0, 0, 0], tone: 0, lineTone: 0.5 });
  // Stops: knobs that open one row of reeds after another.
  range(9, (index) => -1.9 + index * 0.475).forEach((x, index) => {
    kit.add(rod(0.024, 0.16, 10), { at: [x, 0, 0.1], turn: facing, tone: 1, edges: false });
    kit.add(turned([[0.02, 0], [0.075, 0.02], [0.085, 0.07], [0.04, 0.1], [0, 0.105]], 22), { at: [x, 0, 0.16 + (index % 3) * 0.02], turn: facing, tone: index % 2 ? 0.1 : 1, lineTone: 0.5, edges: 40 });
  });
  // The bellows at the back, opened like a fan.
  range(8, (index) => index).forEach((index) => {
    const lean = -0.1 - index * 0.085;
    kit.frame({ at: [0, 0.5, -0.42], turn: [lean, 0, 0] }, () => {
      kit.add(plate(roundedRect(width * 0.94, 1.16, 0.06), index === 7 ? 0.06 : 0.012, 0.004, 5), { at: [0, 0.5, 0], tone: index === 7 ? 0 : index % 2 ? 1 : 0.1, lineTone: index % 2 ? 0 : 1, edges: 40 });
    });
  });
  kit.frame({ at: [0, 0.5, -0.42], turn: [-0.1, 0, 0] }, () => {
    [-1.42, 0, 1.42].forEach((x) => kit.add(plate(roundedRect(1.28, 0.62, 0.08), 0.012, 0.004, 6), { at: [x, 0.72, 0.012], tone: 1, lineTone: 0 }));
    range(5, (ring) => kit.wire(circle(0.1 + ring * 0.06, 0.03, 48).map(([x, y, z]) => [x * 1.6, y + 0.72, z + 0.01]), { closed: true, tone: 0 }));
    [-1.42, 1.42].forEach((x) => range(3, (ring) => kit.wire(circle(0.1 + ring * 0.07, 0.03, 40).map(([a, b, c]) => [a + x, b + 0.72, c + 0.01]), { closed: true, tone: 0 })));
  });
  // Reeds inside the case, seen through the glass: one brass tongue for every key.
  range(25, (index) => index).forEach((index) => kit.add(box(0.06, 0.34 - index * 0.008, 0.012), { at: [-1.97 + index * 0.164, -0.72, 0.1], tone: 1, id: index + 1, move: [0, 0, 0.05] }));
  const data = addKeyboard(kit, 25, 0.164, 0.95, false);
  return { parts: kit.build(), data };
}
