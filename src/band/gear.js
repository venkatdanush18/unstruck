// Real instruments for the band: wood, lacquer, steel and bronze, in meters, as the player sees them.
// The player looks along +z, with the right hand at -x. Holograms stay what the person at the camera plays.
import * as THREE from "../../vendor/three/three.module.js";

const { PI } = Math;
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const range = (count, make) => Array.from({ length: count }, (_, index) => make(index));
const linear = (hex) => new THREE.Color(hex);

const kinds = {
  chrome: { color: "#D9DCE2", metalness: 1, roughness: 0.18 },
  steel: { color: "#9A9DA3", metalness: 1, roughness: 0.38 },
  brass: { color: "#C9993F", metalness: 1, roughness: 0.27 },
  bronze: { color: "#B98A3E", metalness: 1, roughness: 0.34, side: THREE.DoubleSide },
  black: { color: "#0B0B0D", roughness: 0.42 },
  lacquer: { color: "#050506", roughness: 0.08 },
  rubber: { color: "#121214", roughness: 0.9 },
  weave: { color: "#2A2523", roughness: 0.95 },
  cloth: { color: "#17171A", roughness: 1 },
  maple: { color: "#C79352", roughness: 0.35 },
  rosewood: { color: "#33190F", roughness: 0.55 },
  spruce: { color: "#A9743C", roughness: 0.5 },
  ivory: { color: "#EFEBE0", roughness: 0.3 },
  ebony: { color: "#0D0C0E", roughness: 0.28 },
  skin: { color: "#C9C5BA", roughness: 0.7 },
  pearl: { color: "#EDEBE6", roughness: 0.25 },
};
const shared = new Map();
export function material(kind) {
  if (!shared.has(kind)) {
    const { color, ...rest } = kinds[kind] ?? { color: kind, roughness: 0.2 };
    shared.set(kind, new THREE.MeshStandardMaterial({ color: linear(color), ...rest }));
  }
  return shared.get(kind);
}

// Collects shapes and joins those of one material, so an instrument is a handful of draw calls.
export class Bench {
  constructor() { this.piles = new Map(); this.frame = new THREE.Matrix4(); }
  within({ at = [0, 0, 0], turn = [0, 0, 0] }, build) {
    const outer = this.frame;
    this.frame = outer.clone().multiply(matrixOf(at, turn));
    build();
    this.frame = outer;
  }
  add(kind, geometry, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1] } = {}) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.applyMatrix4(this.frame.clone().multiply(matrixOf(at, turn, scale)));
    if (!this.piles.has(kind)) this.piles.set(kind, []);
    this.piles.get(kind).push(flat);
    return this;
  }
  // A straight rod between two points.
  rod(kind, from, to, radius, end = radius, sides = 12) {
    const [a, b] = [vector(...from), vector(...to)];
    const line = b.clone().sub(a);
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(vector(0, 1, 0), line.clone().normalize()));
    return this.add(kind, new THREE.CylinderGeometry(end, radius, line.length(), sides), { at: a.add(b).multiplyScalar(0.5).toArray(), turn: [turn.x, turn.y, turn.z] });
  }
  build() {
    const group = new THREE.Group();
    for (const [kind, pile] of this.piles) {
      const count = pile.reduce((sum, { attributes }) => sum + attributes.position.count, 0);
      const joined = new THREE.BufferGeometry();
      for (const name of ["position", "normal"]) {
        const all = new Float32Array(count * 3);
        let at = 0;
        for (const { attributes } of pile) { all.set(attributes[name].array, at); at += attributes[name].array.length; }
        joined.setAttribute(name, new THREE.BufferAttribute(all, 3));
      }
      const mesh = new THREE.Mesh(joined, material(kind));
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}
const matrixOf = (at, turn, scale = [1, 1, 1]) => new THREE.Matrix4().compose(vector(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), vector(...scale));
export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const disc = (radius, height, sides = 32, top = radius) => new THREE.CylinderGeometry(top, radius, height, sides);
export const hoop = (radius, thick, sides = 48) => new THREE.TorusGeometry(radius, thick, 8, sides);
export const lathe = (outline, sides = 48) => new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), sides);
export const curve = (points, radius, steps = 30, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((point) => vector(...point)), closed), steps, radius, 8, closed);
const smoothShape = (points) => new THREE.Shape(new THREE.CatmullRomCurve3(points.map(([x, y]) => vector(x, y, 0)), true, "centripetal").getPoints(90).map(({ x, y }) => new THREE.Vector2(x, y)));
const sharpShape = (points) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
const slab = (shape, depth, bevel) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 14 });
const facing = [PI / 2, 0, 0];

/* Guitars. Upright: the neck goes up +y, the strings are at +z, y = 0 is the bridge. */
const guitars = {
  guitar: {
    paint: "#A3122E", scale: 0.648, strings: 6, frets: 21, gap: 0.0104,
    body: [[-0.03, 0.262], [-0.1, 0.285], [-0.143, 0.262], [-0.138, 0.2], [-0.118, 0.13], [-0.13, 0.06], [-0.162, -0.02], [-0.16, -0.1], [-0.1, -0.158], [0, -0.17], [0.1, -0.156], [0.158, -0.095], [0.158, -0.015], [0.122, 0.07], [0.112, 0.13], [0.128, 0.2], [0.112, 0.232], [0.07, 0.215], [0.035, 0.19]],
    guard: [[-0.03, 0.2], [-0.1, 0.19], [-0.108, 0.1], [-0.115, 0], [-0.06, 0.02], [0.05, 0.03], [0.1, -0.05], [0.13, -0.03], [0.1, 0.07], [0.085, 0.15], [0.03, 0.17]], guardKind: "pearl",
    pickups: [0.045, 0.1, 0.155], head: [[-0.022, 0], [-0.03, 0.03], [-0.045, 0.06], [-0.042, 0.17], [-0.01, 0.195], [0.03, 0.18], [0.035, 0.15], [0.02, 0.04], [0.022, 0]], fingerboard: "maple", tuners: 6,
  },
  metal: {
    paint: "#7A1408", scale: 0.648, strings: 6, frets: 24, gap: 0.0104, sharp: true,
    body: [[-0.035, 0.235], [-0.07, 0.2], [-0.235, -0.27], [-0.17, -0.29], [-0.035, -0.09], [0, -0.075], [0.035, -0.09], [0.17, -0.29], [0.235, -0.27], [0.07, 0.2], [0.035, 0.235]],
    pickups: [0.035, 0.14], head: [[-0.022, 0], [-0.045, 0.05], [-0.03, 0.2], [0.02, 0.24], [0.022, 0.1], [0.04, 0.04], [0.022, 0]], fingerboard: "rosewood", tuners: 6,
  },
  bass: {
    paint: "#D9C9A3", scale: 0.864, strings: 4, frets: 20, gap: 0.0185,
    body: [[-0.03, 0.33], [-0.1, 0.385], [-0.15, 0.36], [-0.145, 0.27], [-0.115, 0.17], [-0.13, 0.08], [-0.175, 0], [-0.175, -0.09], [-0.11, -0.16], [0, -0.17], [0.11, -0.15], [0.17, -0.07], [0.165, 0.03], [0.12, 0.13], [0.11, 0.2], [0.13, 0.27], [0.115, 0.3], [0.07, 0.28], [0.035, 0.25]],
    guard: [[-0.03, 0.26], [-0.1, 0.27], [-0.1, 0.14], [-0.13, 0], [-0.05, 0.03], [0.05, 0.05], [0.1, 0], [0.13, 0.03], [0.09, 0.14], [0.09, 0.22], [0.03, 0.23]], guardKind: "black",
    pickups: [0.05, 0.13], head: [[-0.025, 0], [-0.04, 0.04], [-0.055, 0.08], [-0.05, 0.22], [-0.01, 0.245], [0.035, 0.22], [0.02, 0.05], [0.025, 0]], fingerboard: "rosewood", tuners: 4,
  },
};
export const fretAt = (scale, fret) => scale * 2 ** (-fret / 12);

function buildGuitar(voice) {
  const plan = guitars[voice];
  const { scale, strings, gap, paint } = plan;
  const bench = new Bench();
  const width = gap * (strings - 1);
  bench.add(paint, slab((plan.sharp ? sharpShape : smoothShape)(plan.body), 0.028, 0.008), { at: [0, 0, -0.022] });
  if (plan.guard) bench.add(plan.guardKind, slab(smoothShape(plan.guard), 0.002, 0), { at: [0, 0, 0.0145] });
  // Neck, fingerboard with frets and dots, nut, head.
  const heel = plan.sharp ? 0.2 : scale * 0.27;
  const long = scale - heel;
  bench.add("maple", new THREE.CylinderGeometry(0.021, 0.027, long, 18, 1, false, PI / 2, PI), { at: [0, heel + long / 2, 0.012], scale: [1, 1, 0.8] });
  bench.add(plan.fingerboard, box(0.05, long + 0.035, 0.006), { at: [0, heel + long / 2 - 0.0175, 0.0155] });
  for (let fret = 1; fret <= plan.frets; fret += 1) bench.add("chrome", box(0.049, 0.0022, 0.0022), { at: [0, fretAt(scale, fret), 0.0193] });
  for (const fret of [3, 5, 7, 9, 12, 15, 17, 19]) {
    const y = (fretAt(scale, fret) + fretAt(scale, fret - 1)) / 2;
    for (const x of fret === 12 ? [-0.013, 0.013] : [0]) bench.add(plan.fingerboard === "maple" ? "black" : "pearl", disc(0.0032, 0.001, 12), { at: [x, y, 0.0188], turn: facing });
  }
  bench.add("ivory", box(0.05, 0.005, 0.009), { at: [0, scale + 0.002, 0.018] });
  bench.add(voice === "metal" ? paint : "maple", slab((plan.sharp ? sharpShape : smoothShape)(plan.head), 0.013, 0.001), { at: [0, scale + 0.004, -0.004], turn: [-0.08, 0, 0] });
  range(plan.tuners, (index) => {
    const y = scale + 0.04 + index * (strings === 4 ? 0.045 : 0.025);
    const x = -0.028 - index * 0.001;
    bench.add("chrome", disc(0.0045, 0.02, 12), { at: [x + 0.008, y, 0.014], turn: facing });
    bench.rod("chrome", [x - 0.008, y, 0], [x - 0.032, y, 0], 0.002);
    bench.add("chrome", new THREE.SphereGeometry(strings === 4 ? 0.012 : 0.008, 12, 8), { at: [x - 0.036, y, 0], scale: [1, 0.8, 0.4] });
    bench.rod("steel", [(index - (strings - 1) / 2) * gap, scale, 0.022], [x + 0.008, y, 0.018], 0.0006, 0.0006, 4);
  });
  // Strings, bridge, pickups, knobs, socket.
  range(strings, (index) => bench.rod("steel", [(index - (strings - 1) / 2) * gap, 0, 0.0255], [(index - (strings - 1) / 2) * gap * 0.8, scale, 0.0225], (strings === 4 ? 0.0013 : 0.0007) * (1.5 - index * 0.13), undefined, 5));
  bench.add("chrome", box(width + 0.03, 0.045, 0.007), { at: [0, -0.012, 0.018] });
  range(strings, (index) => bench.add("chrome", box(gap * 0.72, 0.02, 0.008), { at: [(index - (strings - 1) / 2) * gap, 0, 0.0225] }));
  for (const y of plan.pickups) {
    bench.add(plan.guardKind === "pearl" ? "pearl" : "black", slab(sharpShape([[-0.042, -0.011], [0.042, -0.011], [0.042, 0.011], [-0.042, 0.011]]), 0.005, 0.0015), { at: [0, y, 0.0155] });
    range(strings, (index) => bench.add("chrome", disc(0.0025, 0.002, 10), { at: [(index - (strings - 1) / 2) * gap * 0.95, y, 0.0225], turn: facing }));
  }
  range(plan.sharp ? 2 : 3, (index) => bench.add(plan.guardKind === "pearl" ? "pearl" : "black", disc(0.0115, 0.013, 24, 0.009), { at: plan.sharp ? [0.07 + index * 0.03, -0.1 - index * 0.045, 0.02] : [0.085 + index * 0.017, -0.03 - index * 0.04, 0.02], turn: facing }));
  if (voice === "guitar") bench.add("chrome", curve([[0.03, 0, 0.024], [0.05, 0.02, 0.045], [0.06, 0.09, 0.052], [0.055, 0.13, 0.05]], 0.002, 16));
  const group = bench.build();
  return { group, scale };
}
// The strap goes from the lower end of the body over the left shoulder and back to the upper horn. Points are in the player's frame.
export function buildStrap(points, tone = "cloth") {
  const path = new THREE.CatmullRomCurve3(points.map((point) => (Array.isArray(point) ? vector(...point) : point)), false, "centripetal");
  const steps = 48;
  const [at, faces] = [[], []];
  const middle = points.reduce((sum, point) => sum.add(Array.isArray(point) ? vector(...point) : point), vector(0, 0, 0)).divideScalar(points.length);
  for (let step = 0; step <= steps; step += 1) {
    const point = path.getPoint(step / steps);
    const along = path.getTangent(step / steps);
    const out = point.clone().sub(middle).normalize();
    const side = along.cross(out).normalize().multiplyScalar(0.026);
    at.push(...point.clone().add(side).toArray(), ...point.clone().sub(side).toArray());
    if (step < steps) faces.push(step * 2, step * 2 + 1, step * 2 + 2, step * 2 + 1, step * 2 + 3, step * 2 + 2);
  }
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const paint = material(tone).clone();
  paint.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geometry, paint);
  mesh.castShadow = true;
  return mesh;
}

/* Keys that really go down. first: midi number of the lowest key. Low keys are at the player's left (+x). */
export function addKeys(group, { first, count, height, near, length = 0.15 }) {
  const isBlack = (midi) => [1, 3, 6, 8, 10].includes(midi % 12);
  const whites = range(count, (index) => first + index).filter((midi) => !isBlack(midi));
  const wide = 0.0235;
  const total = whites.length * wide;
  const place = new Map();
  whites.forEach((midi, index) => place.set(midi, { x: total / 2 - (index + 0.5) * wide, black: false }));
  range(count, (index) => first + index).filter(isBlack).forEach((midi) => place.set(midi, { x: place.get(midi - 1).x - wide / 2, black: true }));
  const make = (black, geometry) => {
    const own = [...place].filter(([, key]) => key.black === black);
    const mesh = new THREE.InstancedMesh(geometry, material(black ? "ebony" : "ivory"), own.length);
    own.forEach(([, key], index) => { key.mesh = mesh; key.index = index; });
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  };
  make(false, box(wide - 0.0012, 0.018, length).translate(0, -0.009, 0));
  make(true, box(0.0115, 0.02, length * 0.63).translate(0, 0.004, length * 0.185));
  const move = new THREE.Matrix4();
  const set = (midi, down) => {
    const { x, black, mesh, index } = place.get(midi);
    mesh.setMatrixAt(index, move.makeRotationX(down * 0.055).setPosition(x, height - down * 0.004 + (black ? 0.003 : 0), near + length / 2));
    mesh.instanceMatrix.needsUpdate = true;
  };
  for (const midi of place.keys()) set(midi, 0);
  const pressed = new Map();
  return {
    width: total,
    // Where a fingertip lands.
    spot: (midi) => { const key = place.get(Math.min(first + count - 1, Math.max(first, midi))); return vector(key.x, height + (key.black ? 0.016 : 0.002), near + (key.black ? length * 0.42 : length * 0.24)); },
    press: (midi) => { if (place.has(midi)) pressed.set(midi, 1); },
    move(elapsed) {
      for (const [midi, down] of pressed) {
        const next = down * 2 ** (-elapsed / 110);
        set(midi, next < 0.02 ? 0 : Math.min(1, next * 1.4));
        if (next < 0.02) pressed.delete(midi); else pressed.set(midi, next);
      }
    },
  };
}

function buildPiano() {
  const bench = new Bench();
  const top = 0.98;
  // Seen from above, x to the player's left. The long bass side is at +x, the curve at -x.
  const rim = [[0.74, 0.5], [0.74, 1.5], [0.7, 1.86], [0.52, 1.98], [0.3, 1.9], [0.14, 1.62], [-0.05, 1.36], [-0.36, 1.22], [-0.62, 1.1], [-0.74, 0.9], [-0.74, 0.5]];
  const outline = new THREE.CatmullRomCurve3(rim.slice(1, -1).map(([x, z]) => vector(x, 0, z)), false, "centripetal").getPoints(60).map(({ x, z }) => new THREE.Vector2(x, z));
  const plan = [new THREE.Vector2(0.74, 0.5), ...outline, new THREE.Vector2(-0.74, 0.5)];
  const inner = plan.map(({ x, y }) => new THREE.Vector2(x * 0.955, 1.05 + (y - 1.05) * 0.965));
  const flat = (shape, height) => slab(shape, height, 0).rotateX(PI / 2);
  // Shapes lie flat: extruding goes down from `at`.
  const case_ = new THREE.Shape(plan);
  case_.holes.push(new THREE.Path(inner.slice().reverse()));
  bench.add("lacquer", flat(case_, 0.3), { at: [0, top, 0] });
  bench.add("spruce", flat(new THREE.Shape(inner), 0.02), { at: [0, top - 0.17, 0] });
  const plate = new THREE.Shape(inner.map(({ x, y }) => new THREE.Vector2(x * 0.93, 1.05 + (y - 1.05) * 0.9)));
  for (const [x, z, rx, rz] of [[0.42, 1.25, 0.12, 0.3], [0.12, 1.08, 0.09, 0.24], [-0.18, 0.98, 0.08, 0.16], [-0.44, 0.9, 0.07, 0.1]]) plate.holes.push(new THREE.Path().absellipse(x, z, rx, rz, 0, PI * 2, true));
  bench.add("brass", flat(plate, 0.012), { at: [0, top - 0.09, 0] });
  range(46, (index) => index / 45).forEach((share) => {
    const x = 0.62 - share * 1.26;
    const far = 0.62 + 1.18 * (1 - share) ** 1.3 + 0.24;
    bench.rod(share < 0.3 ? "brass" : "steel", [x, top - 0.068, 0.6], [x + (1 - share) * 0.03, top - 0.068, far], share < 0.3 ? 0.0016 : 0.0008, undefined, 4);
  });
  // The lid, open toward the crowd, on its stick. Its front flap is folded back, so the player is seen.
  const flap = 0.92;
  const lid = plan.filter(({ y }) => y >= flap).map(({ x, y }) => new THREE.Vector2(x - 0.74, y));
  const edge = plan.filter(({ x, y }) => x < 0 && y < flap).reduce((best, point) => (point.y > best.y ? point : best));
  bench.within({ at: [0.74, top + 0.012, 0], turn: [0, 0, -0.24] }, () => {
    bench.add("lacquer", flat(new THREE.Shape([new THREE.Vector2(0, flap), ...lid, new THREE.Vector2(edge.x - 0.74, flap)]), 0.018), { at: [0, 0.018, 0] });
    bench.add("lacquer", box(1.4, 0.018, 0.4), { at: [-0.71, 0.03, flap + 0.21], turn: [0.03, 0, 0] });
  });
  bench.rod("lacquer", [-0.62, top - 0.01, 1.0], [-0.62, top + 0.34, 1.06], 0.009);
  // Key bed, cheeks, fallboard, music desk, lyre, legs.
  bench.add("lacquer", box(1.48, 0.1, 0.32), { at: [0, 0.655, 0.41] });
  for (const side of [-1, 1]) bench.add("lacquer", box(0.1, 0.18, 0.28), { at: [side * 0.69, 0.79, 0.4] });
  bench.add("lacquer", box(1.3, 0.13, 0.02), { at: [0, 0.79, 0.5], turn: [0.12, 0, 0] });
  bench.add("cloth", box(1.28, 0.004, 0.004), { at: [0, 0.732, 0.487] });
  bench.add("lacquer", box(0.72, 0.22, 0.012), { at: [0, top + 0.11, 0.64], turn: [0.28, 0, 0] });
  bench.add("ivory", box(0.42, 0.25, 0.003), { at: [0, top + 0.13, 0.626], turn: [0.28, 0, 0] });
  for (const [x, z] of [[0.62, 0.55], [-0.62, 0.55], [0.46, 1.68]]) {
    bench.add("lacquer", lathe([[0.03, 0], [0.034, 0.05], [0.045, 0.1], [0.05, 0.35], [0.07, 0.56], [0.075, 0.68]], 20), { at: [x, 0, z] });
    bench.add("brass", disc(0.028, 0.045, 18), { at: [x, 0.024, z], turn: [0, 0, PI / 2] });
  }
  for (const x of [-0.07, 0.07]) bench.rod("lacquer", [x, 0.1, 0.72], [x, 0.66, 0.7], 0.012);
  bench.add("lacquer", box(0.24, 0.05, 0.1), { at: [0, 0.1, 0.71] });
  for (const x of [-0.06, 0, 0.06]) bench.add("brass", box(0.022, 0.008, 0.09), { at: [x, 0.08, 0.63], turn: [-0.1, 0, 0] });
  addBench(bench);
  const group = bench.build();
  return { group, keys: addKeys(group, { first: 28, count: 76, height: 0.735, near: 0.335 }) };
}
function addBench(bench) {
  bench.add("cloth", slab(sharpShape([[-0.3, -0.16], [0.3, -0.16], [0.3, 0.16], [-0.3, 0.16]]), 0.05, 0.012).rotateX(PI / 2), { at: [0, 0.5, -0.06] });
  bench.add("lacquer", box(0.58, 0.05, 0.3), { at: [0, 0.41, -0.06] });
  for (const x of [-0.26, 0.26]) for (const z of [-0.18, 0.06]) bench.rod("lacquer", [x, 0, z], [x, 0.4, z], 0.014, 0.02);
}

function buildSynth(glow) {
  const bench = new Bench();
  const board = (y, z, tilt, long, deep) => bench.within({ at: [0, y, z], turn: [tilt, 0, 0] }, () => {
    bench.add("black", box(long, 0.085, deep));
    for (const side of [-1, 1]) bench.add("rosewood", box(0.022, 0.1, deep + 0.01), { at: [side * (long / 2 + 0.011), 0, 0] });
    range(18, (index) => bench.add(index % 6 === 5 ? "pearl" : "rubber", disc(0.011, 0.018, 18, 0.009), { at: [long * 0.44 - index % 9 * long * 0.068, 0.05, deep * 0.3 - Math.floor(index / 9) * 0.045] }));
    range(8, (index) => bench.add("chrome", box(0.007, 0.014, 0.012), { at: [-long * 0.18 - index * 0.032, 0.048, deep * 0.2 + index % 3 * 0.012] }));
    range(10, (index) => bench.add("lamp", box(0.012, 0.004, 0.006), { at: [long * 0.42 - index * 0.03, 0.044, deep * 0.07] }));
    bench.add("lamp", box(0.12, 0.003, 0.04), { at: [-long * 0.02, 0.0435, deep * 0.32] });
  });
  board(0.92, 0.5, 0, 0.9, 0.34);
  board(1.12, 0.72, -0.42, 0.78, 0.24);
  for (const side of [-1, 1]) {
    bench.rod("black", [side * 0.34, 0.02, 0.36], [side * -0.3, 0.87, 0.5], 0.014);
    bench.rod("black", [side * 0.38, 0.02, 0.3], [side * 0.38, 0.02, 0.78], 0.014);
    bench.rod("black", [side * 0.34, 0.87, 0.6], [side * 0.34, 1.08, 0.74], 0.012);
  }
  const lamp = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: glow, emissiveIntensity: 1.6 });
  shared.set("lamp", lamp);
  const group = bench.build();
  shared.delete("lamp");
  const keys = addKeys(group, { first: 36, count: 61, height: 0.966, near: 0.325, length: 0.13 });
  return { group, keys };
}

/* Drums, for a right-handed player on the stool at z = 0. */
const drumPlan = {
  snare: { at: [0.13, 0.68, 0.43], radius: 0.18, deep: 0.14, turn: [0.09, 0, 0], shell: "chrome" },
  tom: { at: [0.14, 0.92, 0.74], radius: 0.155, deep: 0.2, turn: [-0.34, 0, -0.06], extra: { at: [-0.2, 0.92, 0.74], radius: 0.165, deep: 0.22, turn: [-0.34, 0, 0.06] } },
  floor: { at: [-0.48, 0.66, 0.4], radius: 0.205, deep: 0.38, turn: [-0.05, 0, 0.08] },
  hat: { at: [0.47, 0.93, 0.5], radius: 0.18, metal: true, turn: [0, 0, 0] },
  cymbal: { at: [0.52, 1.28, 0.92], radius: 0.22, metal: true, turn: [-0.3, 0, 0.16], extra: { at: [-0.62, 1.12, 0.82], radius: 0.26, metal: true, turn: [-0.24, 0, -0.22] } },
};
function buildDrums(paint) {
  const bench = new Bench();
  const moving = new Map();
  const drum = ({ at, radius, deep, turn, shell = paint }, lugs = 8) => bench.within({ at, turn }, () => {
    bench.add(shell, new THREE.CylinderGeometry(radius, radius, deep, 48, 1, true), { at: [0, -deep / 2, 0] });
    bench.add("skin", disc(radius * 0.99, 0.004, 48), { at: [0, 0.001, 0] });
    bench.add("skin", disc(radius * 0.99, 0.004, 48), { at: [0, -deep, 0] });
    for (const y of [0.002, -deep]) bench.add("chrome", hoop(radius + 0.005, 0.0055), { at: [0, y, 0], turn: facing });
    range(lugs, (index) => index / lugs * PI * 2 + 0.2).forEach((angle) => {
      const [x, z] = [Math.cos(angle) * (radius + 0.011), Math.sin(angle) * (radius + 0.011)];
      bench.add("chrome", new THREE.CapsuleGeometry(0.0075, Math.min(0.05, deep * 0.3), 4, 8), { at: [x, -deep / 2, z] });
      bench.rod("chrome", [x, 0.006, z], [x, -deep, z], 0.0025, undefined, 6);
    });
  });
  drum(drumPlan.snare, 10);
  drum(drumPlan.tom, 6);
  drum(drumPlan.tom.extra, 6);
  drum(drumPlan.floor);
  // The kick lies on its side, its front to the crowd.
  bench.within({ at: [-0.03, 0.29, 1.0], turn: [PI / 2, 0, 0] }, () => {
    bench.add(paint, new THREE.CylinderGeometry(0.275, 0.275, 0.4, 64, 1, true), { at: [0, -0.2, 0] });
    bench.add("black", disc(0.27, 0.004, 64), { at: [0, 0.004, 0] });
    bench.add("skin", disc(0.27, 0.004, 64), { at: [0, -0.402, 0] });
    for (const y of [0, -0.4]) bench.add(paint, new THREE.CylinderGeometry(0.288, 0.288, 0.035, 64, 1, true), { at: [0, y, 0] }).add("chrome", hoop(0.288, 0.005, 64), { at: [0, y + (y ? -0.017 : 0.017), 0], turn: facing });
    range(10, (index) => index / 10 * PI * 2).forEach((angle) => bench.rod("chrome", [Math.cos(angle) * 0.296, 0.01, Math.sin(angle) * 0.296], [Math.cos(angle) * 0.296, -0.41, Math.sin(angle) * 0.296], 0.004, undefined, 8));
  });
  for (const side of [-1, 1]) bench.rod("chrome", [side * 0.25 - 0.03, 0.2, 0.9], [side * 0.36 - 0.03, 0, 1.02], 0.007);
  for (const { at } of [drumPlan.tom, drumPlan.tom.extra]) bench.rod("chrome", [at[0] * 0.2 - 0.03, 0.55, 0.8], [at[0] * 0.75, at[1] - 0.12, at[2] + 0.02], 0.011);
  const tripod = (x, z, top, foot = 0.24) => {
    bench.rod("chrome", [x, 0.1, z], [x, top * 0.6, z], 0.0125).rod("chrome", [x, top * 0.6, z], [x, top, z], 0.0075);
    bench.add("chrome", disc(0.018, 0.035, 14), { at: [x, top * 0.6, z] });
    range(3, (index) => index / 3 * PI * 2 + x * 3).forEach((angle) => bench.rod("chrome", [x, 0.3, z], [x + Math.cos(angle) * foot, 0.012, z + Math.sin(angle) * foot], 0.007));
  };
  tripod(0.13, 0.43, 0.54, 0.2);
  tripod(0.47, 0.5, 0.99);
  tripod(0.56, 0.94, 1.25, 0.28);
  tripod(-0.66, 0.84, 1.09, 0.28);
  for (const angle of [0.6, 2.7, 4.7]) bench.rod("chrome", [-0.48 + Math.cos(angle) * 0.22, 0.45, 0.4 + Math.sin(angle) * 0.22], [-0.48 + Math.cos(angle) * 0.225, 0.01, 0.4 + Math.sin(angle) * 0.225], 0.006);
  // Pedals and the stool.
  bench.add("steel", box(0.085, 0.012, 0.27), { at: [-0.1, 0.055, 0.42], turn: [-0.2, 0, 0] }).rod("chrome", [-0.03, 0.06, 0.56], [-0.03, 0.29, 0.58], 0.005).add("cloth", new THREE.SphereGeometry(0.026, 14, 10), { at: [-0.03, 0.3, 0.59] });
  bench.add("steel", box(0.08, 0.012, 0.26), { at: [0.4, 0.05, 0.34], turn: [-0.18, 0.2, 0] });
  bench.add("cloth", lathe([[0, 0], [0.165, 0], [0.18, 0.02], [0.175, 0.06], [0.14, 0.075], [0, 0.07]], 36), { at: [0, 0.44, -0.05] });
  bench.rod("chrome", [0, 0.08, -0.05], [0, 0.44, -0.05], 0.016);
  range(3, (index) => index / 3 * PI * 2 + 0.5).forEach((angle) => bench.rod("chrome", [0, 0.26, -0.05], [Math.cos(angle) * 0.23, 0.01, -0.05 + Math.sin(angle) * 0.23], 0.008));
  const group = bench.build();
  const cymbal = ({ at, radius, turn }) => {
    const swing = new THREE.Group();
    swing.position.set(...at);
    swing.rotation.set(...turn);
    const outline = [[0.004, 0.026], [radius * 0.12, 0.024], [radius * 0.2, 0.012], [radius * 0.6, 0.004], [radius, -0.008]];
    const mesh = new THREE.Mesh(lathe(outline, 64), material("bronze"));
    mesh.castShadow = true;
    swing.add(mesh);
    const nut = new THREE.Mesh(disc(0.012, 0.03, 12), material("rubber"));
    nut.position.y = 0.035;
    swing.add(nut);
    group.add(swing);
    return { swing, turn, energy: 0 };
  };
  moving.set("cymbal", [cymbal(drumPlan.cymbal)]);
  cymbal(drumPlan.cymbal.extra);
  const [upper, lower] = [cymbal(drumPlan.hat), cymbal({ ...drumPlan.hat, at: [0.47, 0.915, 0.5] })];
  lower.swing.scale.y = -1;
  moving.set("hat", [upper]);
  return {
    group,
    // Where the tip of a stick lands.
    spot(id) {
      const { at, radius, metal } = drumPlan[id];
      return vector(at[0], at[1], at[2]).add(metal ? vector(-Math.sign(at[0]) * radius * 0.45, 0, -radius * 0.62) : vector(0, 0.004, -radius * 0.12));
    },
    hit(id, velocity) { for (const item of moving.get(id) ?? []) { item.energy = velocity; item.age = 0; } },
    move(elapsed) {
      for (const [id, items] of moving) for (const item of items) {
        if (item.energy < 0.01) continue;
        item.age += elapsed;
        item.energy *= 2 ** (-elapsed / (id === "hat" ? 70 : 480));
        const rock = Math.sin(item.age * (id === "hat" ? 0.05 : 0.014)) * item.energy;
        item.swing.rotation.set(item.turn[0] + rock * 0.2, item.turn[1], item.turn[2] + rock * 0.12);
      }
    },
  };
}
export function buildStick() {
  const stick = new Bench().add("maple", lathe([[0, 0], [0.0072, 0.004], [0.0072, 0.3], [0.0035, 0.385], [0.0055, 0.395], [0.0045, 0.406], [0, 0.408]], 12)).build();
  return stick;
}

export function buildInstrument(voice, glow) {
  if (guitars[voice]) return buildGuitar(voice);
  if (voice === "piano") return buildPiano();
  if (voice === "synth") return buildSynth(glow);
  if (voice === "drums") return buildDrums("#8A5A12");
  return null;
}
