// Real dholak, tabla, sitar and harmonium, and the carpeted platform they are played on. In meters, as the player sees them:
// the player sits at 0 and looks along +z, with the right hand at -x.
import * as THREE from "../../vendor/three/three.module.js";
import { addKeys, Bench, box, curve, disc, hoop, lathe, material } from "./gear.js";

const { PI } = Math;
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const range = (count, make) => Array.from({ length: count }, (_, index) => make(index));
const facing = [PI / 2, 0, 0];
const paste = "#141113";
const hide = "#D8C6A4";
const strap = "#B99A6B";

// One drum standing up, its skin at y = 0. outline: radius and depth of the shell.
function standing(bench, { shell, outline, straps, blocks = false }) {
  const [top] = outline[0];
  bench.add(shell, lathe(outline.map(([radius, depth]) => [radius, -depth]), 32));
  bench.add(hide, disc(top, 0.004, 32)).add(strap, hoop(top + 0.002, 0.0065, 32), { at: [0, -0.004, 0], turn: facing });
  bench.add("#C2AC84", new THREE.RingGeometry(top * 0.8, top * 0.98, 32), { at: [0, 0.0028, 0], turn: [-PI / 2, 0, 0] });
  const [low, deep] = outline.at(-2);
  const wide = Math.max(...outline.map(([radius]) => radius));
  range(straps, (index) => index / straps * PI * 2).forEach((angle, index) => {
    const point = (radius, depth, turn) => [Math.cos(angle + turn) * radius, -depth, Math.sin(angle + turn) * radius];
    bench.rod(strap, point(top + 0.005, 0.006, 0), point(wide + 0.004, deep * 0.45, 0.1), 0.0022, undefined, 4);
    bench.rod(strap, point(wide + 0.004, deep * 0.45, 0.1), point(low + 0.004, deep, 0.2), 0.0022, undefined, 4);
    if (blocks && index % 2 === 0) bench.rod("maple", point(wide + 0.013, deep * 0.36, 0.1), point(wide + 0.013, deep * 0.62, 0.1), 0.01, undefined, 8);
  });
}

const tablaPlan = {
  bayan: { at: [0.155, 0.265, 0.47], turn: [-0.2, 0, 0.05], radius: 0.112, spot: [-0.02, 0.028], spotSize: 0.04 },
  dayan: { at: [-0.13, 0.285, 0.47], turn: [-0.24, 0, -0.08], radius: 0.073, spot: [0, 0], spotSize: 0.032 },
};
// Where each stroke lands, from the middle of its skin: across and away from the player.
const strokes = { ge: ["bayan", 0.0, -0.045], ke: ["bayan", 0.03, 0.02], na: ["dayan", 0.022, 0.048], tin: ["dayan", -0.018, 0.026], te: ["dayan", 0, 0] };
export function buildTabla() {
  const bench = new Bench();
  const shells = {
    bayan: { shell: "chrome", straps: 14, outline: [[0.112, 0], [0.126, 0.04], [0.128, 0.09], [0.112, 0.15], [0.075, 0.2], [0.045, 0.222], [0.001, 0.225]] },
    dayan: { shell: "rosewood", straps: 14, blocks: true, outline: [[0.073, 0], [0.086, 0.08], [0.092, 0.16], [0.085, 0.235], [0.001, 0.24]] },
  };
  for (const [name, { at, turn, spot, spotSize }] of Object.entries(tablaPlan)) {
    bench.within({ at, turn }, () => {
      standing(bench, shells[name]);
      bench.add(paste, disc(spotSize, 0.003, 28), { at: [spot[0], 0.0025, spot[1]] });
    });
    bench.add(name === "bayan" ? "#7A1733" : "#1D4A6B", new THREE.TorusGeometry(name === "bayan" ? 0.082 : 0.09, 0.03, 10, 28), { at: [at[0], 0.03, at[2] + 0.02], turn: facing });
  }
  const spots = Object.fromEntries(Object.entries(strokes).map(([id, [drum, x, z]]) => {
    const { at, turn } = tablaPlan[drum];
    return [id, vector(x, 0.003, z).applyEuler(new THREE.Euler(...turn)).add(vector(...at))];
  }));
  return { group: bench.build(), spot: (id) => spots[id].clone() };
}

const dholakAt = [0, 0.29, 0.29];
const half = 0.235;
export function buildDholak() {
  const bench = new Bench();
  // It lies across the lap: the deep skin at the left hand (+x), the bright one at the right.
  const radius = (share) => 0.092 + share * 0.02 + Math.sin(share * PI) * 0.036;
  bench.within({ at: dholakAt, turn: [0, 0, -PI / 2] }, () => {
    // Inside this frame y runs along the drum, toward +x.
    const outline = range(15, (index) => [radius(index / 14), -half + index / 14 * half * 2]);
    bench.add("#7C3A17", lathe(outline, 36));
    for (const [side, size] of [[-1, radius(0)], [1, radius(1)]]) {
      bench.add(hide, disc(size + 0.002, 0.005, 36), { at: [0, side * half, 0] });
      bench.add(strap, hoop(size + 0.004, 0.0075, 36), { at: [0, side * (half - 0.006), 0], turn: facing });
    }
    bench.add(paste, disc(0.036, 0.004, 28), { at: [0, -half - 0.002, 0] });
    for (const share of [0.12, 0.5, 0.88]) bench.add("brass", hoop(radius(share) + 0.001, 0.003, 36), { at: [0, -half + share * half * 2, 0], turn: facing });
    const turns = 12;
    range(turns, (index) => index / turns * PI * 2).forEach((angle) => {
      const line = (from, to, a, b) => curve(range(5, (step) => {
        const share = from + (to - from) * step / 4;
        const turn = a + (b - a) * step / 4;
        return [Math.cos(turn) * (radius(share) + 0.004), -half + share * half * 2, Math.sin(turn) * (radius(share) + 0.004)];
      }), 0.0026, 5);
      const next = PI * 2 / turns;
      bench.add("ivory", line(0.02, 0.98, angle, angle + next / 2)).add("ivory", line(0.98, 0.02, angle + next / 2, angle + next));
      bench.add("brass", new THREE.SphereGeometry(0.0075, 8, 6), { at: [Math.cos(angle) * (radius(0.2) + 0.005), -half + 0.2 * half * 2, Math.sin(angle) * (radius(0.2) + 0.005)] });
    });
  });
  const place = { ge: [1, -0.01, 0.02], ke: [1, 0.035, 0.03], na: [-1, 0.03, 0.035], te: [-1, -0.01, 0.01], tin: [-1, 0.01, 0.03] };
  return { group: bench.build(), spot: (id) => { const [side, y, z] = place[id]; return vector(dholakAt[0] + side * (half + 0.004), dholakAt[1] + y, dholakAt[2] + z); } };
}

export const sitarScale = 0.9;
export function buildSitar() {
  const bench = new Bench();
  const wood = "#6B2E12";
  // Upright: y = 0 is the bridge, the neck goes up, the strings are in front (+z).
  bench.add(wood, lathe(range(12, (index) => index / 11 * PI / 2).map((down) => [Math.max(0.0005, Math.cos(down) * 0.165), Math.sin(down) * 0.15]), 36), { turn: [-PI / 2, 0, 0], at: [0, -0.01, 0] });
  bench.add("maple", disc(0.162, 0.01, 40), { at: [0, -0.01, 0.002], turn: facing }).add("ivory", hoop(0.158, 0.0035, 40), { at: [0, -0.01, 0.007] });
  range(10, (index) => index / 10 * PI * 2).forEach((angle) => bench.add(wood, new THREE.SphereGeometry(0.0085, 8, 5), { at: [Math.cos(angle) * 0.125, -0.01 + Math.sin(angle) * 0.125, 0.007], scale: [1, 1, 0.3] }));
  // The neck, rounded behind, with ivory edges.
  const [low, top] = [0.13, 1.06];
  bench.add(wood, new THREE.CylinderGeometry(0.041, 0.05, top - low, 16, 1, false, PI / 2, PI), { at: [0, (low + top) / 2, 0.004] });
  bench.add("rosewood", box(0.084, top - low, 0.005), { at: [0, (low + top) / 2, 0.004] });
  for (const x of [-0.041, 0.041]) bench.add("ivory", box(0.004, top - low, 0.007), { at: [x, (low + top) / 2, 0.006] });
  range(19, (index) => index + 1).forEach((fret) => {
    const y = sitarScale * 2 ** (-fret / 12);
    if (y > 0.2) bench.add("brass", curve([[-0.043, y, 0.008], [-0.02, y, 0.019], [0.02, y, 0.019], [0.043, y, 0.008]], 0.0024, 6));
  });
  // Seven strings, the bridge and the nut, pegs in front and on the side.
  range(7, (index) => (index - 3) * 0.0095).forEach((x, index) => bench.rod(index < 3 ? "brass" : "steel", [x * 1.15, 0, 0.03], [x, sitarScale, 0.025], 0.0007, undefined, 4));
  bench.add("ivory", box(0.08, 0.022, 0.007), { at: [0, 0, 0.022] }).add("ivory", box(0.078, 0.006, 0.016), { at: [0, sitarScale, 0.016] });
  const peg = (at, turn) => bench.within({ at, turn }, () => bench.add("ebony", disc(0.004, 0.05, 8), { at: [0, 0.02, 0] }).add("ebony", lathe([[0.004, 0.04], [0.013, 0.05], [0.015, 0.062], [0.008, 0.072], [0.0005, 0.074]], 12)).add("ivory", new THREE.SphereGeometry(0.004, 8, 6), { at: [0, 0.076, 0] }));
  for (const [x, y] of [[-0.015, 1.03], [0.015, 0.98]]) peg([x, y, 0.01], facing);
  for (const y of [1.035, 0.985, 0.935]) peg([-0.04, y, -0.012], [0, 0, PI / 2]);
  range(9, (index) => 0.85 - index * 0.062).forEach((y) => bench.rod("ebony", [-0.04, y, -0.01], [-0.062, y, -0.01], 0.0045, 0.006, 6));
  bench.add(wood, new THREE.SphereGeometry(0.03, 14, 10), { at: [0, top + 0.012, -0.004], scale: [1.4, 0.8, 0.9] });
  // The second gourd behind the head.
  bench.add(wood, new THREE.SphereGeometry(0.095, 24, 16), { at: [0, 0.86, -0.135] }).rod("brass", [0, 0.86, -0.05], [0, 0.86, -0.03], 0.016);
  return { group: bench.build(), scale: sitarScale };
}

export function buildHarmonium() {
  const bench = new Bench();
  const wood = "#5A2410";
  const [near, wide, deep, tall] = [0.36, 0.6, 0.3, 0.2];
  const middle = near + deep / 2;
  bench.add(wood, box(wide, tall - 0.03, deep), { at: [0, (tall - 0.03) / 2, middle] });
  for (const side of [-1, 1]) bench.add(wood, box(0.035, 0.06, deep), { at: [side * (wide / 2 - 0.0175), tall, middle] }).add("brass", curve([[side * 0.301, 0.13, near + 0.09], [side * 0.325, 0.12, near + 0.1], [side * 0.325, 0.12, near + 0.2], [side * 0.301, 0.13, near + 0.21]], 0.005, 10));
  bench.add("ivory", box(wide, 0.006, 0.003), { at: [0, 0.03, near - 0.001] }).add("ivory", box(wide, 0.006, 0.003), { at: [0, tall - 0.05, near - 0.001] });
  range(9, (index) => -0.24 + index * 0.06).forEach((x) => bench.add("ivory", disc(0.0095, 0.016, 12), { at: [x, tall - 0.028, near - 0.008], turn: facing }));
  bench.add(wood, box(wide - 0.07, 0.05, 0.11), { at: [0, tall + 0.005, near + 0.235] });
  // The side toward the crowd: brass flowers in frames.
  for (const x of [-0.18, 0, 0.18]) {
    bench.add("brass", box(0.15, 0.1, 0.003), { at: [x, 0.09, near + deep + 0.001] }).add(wood, box(0.138, 0.088, 0.004), { at: [x, 0.09, near + deep + 0.0015] });
    range(6, (index) => index / 6 * PI * 2).forEach((angle) => bench.add("brass", hoop(0.013, 0.0022, 14), { at: [x + Math.cos(angle) * 0.02, 0.09 + Math.sin(angle) * 0.02, near + deep + 0.004] }));
  }
  const group = bench.build();
  // The bellows: a lid at the back that the left hand opens and closes.
  const flap = new Bench();
  range(5, (index) => flap.add(index % 2 ? "#8E1B2E" : "ivory", box(wide - 0.05 - index * 0.004, 0.16, 0.006), { at: [0, 0.08, 0.004 + index * 0.007], turn: [index * 0.05, 0, 0] }));
  flap.add(wood, box(wide - 0.03, 0.18, 0.012), { at: [0, 0.088, 0.045], turn: [0.27, 0, 0] });
  const bellows = flap.build();
  bellows.position.set(0, tall + 0.02, near + 0.28);
  group.add(bellows);
  return {
    group,
    keys: addKeys(group, { first: 48, count: 37, height: tall - 0.004, near: near + 0.02, length: 0.12 }),
    // open: 0 closed, 1 open. Gives the place of the hand on it.
    pump(open) { bellows.rotation.x = 0.42 + open * 0.4; bellows.updateMatrix(); return vector(0.15, 0.185, 0.045).applyMatrix4(bellows.matrix); },
  };
}

// The platform: a low stage of its own, a red carpet, cushions and a garland of marigolds.
export function createPlatform(height, seats) {
  const [wide, deep, middle] = [2.35, 1.15, 0.72];
  const size = 512;
  const canvas = Object.assign(document.createElement("canvas"), { width: size * 2, height: size });
  const paint = canvas.getContext("2d");
  const frame = (inset, fill) => { paint.fillStyle = fill; paint.fillRect(inset, inset, size * 2 - inset * 2, size - inset * 2); };
  [[0, "#2b0a12"], [14, "#b98a3e"], [20, "#4a0f1c"], [62, "#b98a3e"], [66, "#7a1626"]].forEach(([inset, fill]) => frame(inset, fill));
  const flower = (x, y, reach, petals, colors) => colors.forEach((fill, ring) => {
    paint.fillStyle = fill;
    for (let petal = 0; petal < petals; petal += 1) {
      const angle = petal / petals * PI * 2 + ring * 0.3;
      const away = reach * (1 - ring * 0.32);
      paint.beginPath();
      paint.ellipse(x + Math.cos(angle) * away * 0.55, y + Math.sin(angle) * away * 0.55, away * 0.45, away * 0.2, angle, 0, PI * 2);
      paint.fill();
    }
  });
  for (let x = 41; x < size * 2; x += 47) for (const y of [41, size - 41]) flower(x, y, 15, 6, ["#c79a4a", "#1f3b57"]);
  for (let y = 88; y < size - 60; y += 47) for (const x of [41, size * 2 - 41]) flower(x, y, 15, 6, ["#c79a4a", "#1f3b57"]);
  for (let row = 0; row < 6; row += 1) for (let column = 0; column < 13; column += 1) flower(100 + column * 68 + (row % 2) * 34, 104 + row * 61, 17, 5, ["#a34a3a", "#d0a95a"]);
  flower(size, size / 2, 120, 12, ["#1f3b57", "#c79a4a", "#7a1626"]);
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 4;
  const group = new THREE.Group();
  const block = new THREE.Mesh(box(wide * 2 + 0.16, height, deep * 2 + 0.16).translate(0, height / 2 - 0.006, middle), new THREE.MeshLambertMaterial({ color: "#3A0C17" }));
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(wide * 2, deep * 2).rotateX(-PI / 2).translate(0, height, middle), new THREE.MeshLambertMaterial({ map: picture, color: 0xb4b4b4 }));
  block.receiveShadow = carpet.receiveShadow = true;
  group.add(block, carpet);
  const bench = new Bench();
  for (const { at, facing: turn } of seats) bench.within({ at: [at.x, height, at.z], turn: [0, turn, 0] }, () => {
    bench.add("#8C1D38", new THREE.CylinderGeometry(0.3, 0.32, 0.05, 28), { at: [0, 0.02, -0.02] });
    bench.add("#C98A2B", new THREE.CapsuleGeometry(0.095, 0.42, 5, 16), { at: [0, 0.1, -0.42], turn: [0, 0, PI / 2] });
  });
  group.add(bench.build());
  // Marigolds hang along the front edge in arcs.
  const count = 170;
  const marigolds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.027, 1), new THREE.MeshLambertMaterial({ flatShading: true }), count);
  const spot = new THREE.Matrix4();
  range(count, (index) => {
    const share = index / (count - 1);
    const sag = Math.abs(Math.sin(share * PI * 8));
    marigolds.setMatrixAt(index, spot.makeRotationY(index * 1.7).setPosition((share * 2 - 1) * (wide + 0.06), height - 0.025 - sag * 0.13, middle + deep + 0.1));
    marigolds.setColorAt(index, new THREE.Color(index % 5 ? "#F08A12" : "#F6C21C"));
  });
  group.add(marigolds);
  return group;
}
