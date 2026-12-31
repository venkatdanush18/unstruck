// The instruments, part by part. Playable positions (strings, keys, drum heads) are exact: play.js aims at them.
import * as THREE from "../../vendor/three/three.module.js";
import { whiteShare } from "../../theme.js";
import { buildDholak, buildHarmonium, buildSitar, buildTabla } from "./indian.js";
import { ball, box, cable, circle, hoop, Kit, plate, rod, roundedRect, turned } from "./kit.js";

const quarter = Math.PI / 2;
const facing = [quarter, 0, 0];
const range = (count, build) => Array.from({ length: count }, (_, index) => build(index));

function curves(start, steps, width = 1) {
  const shape = new THREE.Shape();
  shape.moveTo(start[0] * width, start[1]);
  for (const step of steps) {
    const values = step.map((value, index) => index % 2 ? value : value * width);
    if (step.length === 2) shape.lineTo(...values);
    else shape.bezierCurveTo(...values);
  }
  return shape;
}

const bodies = {
  // Offset double cutaway. The longer horn is on the right, which is the upper side once the neck points left.
  guitar: () => curves([0, -1.95], [
    [-0.7, -1.98, -1.15, -1.6, -1.08, -1.1], [-1.02, -0.75, -0.78, -0.72, -0.8, -0.42], [-0.82, -0.12, -0.98, 0.1, -0.86, 0.26], [-0.72, 0.4, -0.52, 0.1, -0.3, -0.02],
    [0.3, 0.02], [0.5, 0.12, 0.7, 0.62, 0.92, 0.55], [1.1, 0.45, 0.92, 0.05, 0.86, -0.3], [0.8, -0.65, 1.1, -0.7, 1.16, -1.1], [1.22, -1.65, 0.75, -1.95, 0, -1.95],
  ]),
  bass: () => curves([0, -1.98], [
    [-0.75, -2.02, -1.1, -1.65, -1.02, -1.12], [-0.98, -0.78, -0.72, -0.72, -0.74, -0.4], [-0.76, -0.1, -0.96, 0.16, -0.84, 0.34], [-0.68, 0.48, -0.5, 0.12, -0.3, -0.02],
    [0.3, 0.02], [0.46, 0.16, 0.62, 0.86, 0.86, 0.8], [1.08, 0.7, 0.86, 0.12, 0.8, -0.28], [0.76, -0.62, 1.08, -0.76, 1.1, -1.18], [1.12, -1.7, 0.7, -1.96, 0, -1.98],
  ], 1.1),
  metal: () => curves([-0.3, 0.05], [
    [-0.5, 0.1, -0.7, 0.3, -0.86, 0.5], [-0.86, 0.1, -0.86, -0.3, -0.8, -0.55], [-1.0, -1.0, -1.2, -1.6, -1.42, -2.1], [-1.0, -1.95, -0.5, -1.75, -0.2, -1.5], [0.2, -1.5],
    [0.55, -1.7, 0.9, -1.8, 1.24, -1.78], [1.06, -1.4, 0.92, -0.95, 0.84, -0.55], [0.9, -0.1, 1.0, 0.45, 1.16, 0.95], [0.8, 0.7, 0.5, 0.2, 0.3, 0.05],
  ]),
};
const guards = {
  guitar: () => curves([-0.3, -0.06], [
    [-0.45, 0.02, -0.6, 0.16, -0.74, 0.12], [-0.82, 0.0, -0.66, -0.2, -0.65, -0.42], [-0.64, -0.7, -0.88, -0.82, -0.92, -1.12], [-0.95, -1.5, -0.72, -1.76, -0.44, -1.74], [-0.36, -1.6, -0.42, -1.2, -0.38, -1.1],
    [0.4, -1.1], [0.6, -0.98, 0.72, -0.7, 0.7, -0.4], [0.7, -0.1, 0.84, 0.2, 0.84, 0.36], [0.68, 0.36, 0.5, 0.06, 0.3, -0.04],
  ]),
  bass: () => curves([-0.3, -0.06], [
    [-0.45, 0.02, -0.56, 0.22, -0.7, 0.2], [-0.76, 0.0, -0.6, -0.2, -0.6, -0.4], [-0.6, -0.7, -0.84, -0.85, -0.86, -1.15], [-0.88, -1.5, -0.7, -1.76, -0.46, -1.74], [-0.4, -1.5, -0.44, -1.2, -0.4, -1.12],
    [0.42, -1.12], [0.6, -0.96, 0.66, -0.7, 0.62, -0.4], [0.62, -0.1, 0.78, 0.36, 0.78, 0.56], [0.6, 0.5, 0.42, 0.08, 0.3, -0.04],
  ], 1.1),
  metal: () => curves([-0.3, -0.06], [
    [-0.45, 0.0], [-0.68, -0.2], [-0.64, -0.6], [-0.78, -1.02], [-0.98, -1.66], [-0.62, -1.62], [-0.4, -1.42], [-0.38, -1.14], [0.38, -1.14], [0.68, -1.3], [0.7, -0.6], [0.72, -0.1], [0.86, 0.42], [0.5, 0.04], [0.3, -0.05],
  ]),
};
const heads = {
  guitar: () => curves([-0.25, 2.56], [[-0.3, 2.7, -0.42, 2.72, -0.4, 2.9], [-0.36, 3.2, -0.3, 3.42, -0.1, 3.56], [0.12, 3.68, 0.34, 3.6, 0.32, 3.4], [0.3, 3.24, 0.1, 3.22, 0.12, 3.0], [0.14, 2.82, 0.26, 2.74, 0.25, 2.56]]),
  metal: () => curves([-0.25, 2.56], [[-0.42, 2.78], [-0.36, 3.5], [0.42, 3.82], [0.12, 3.4], [0.2, 2.84], [0.25, 2.56]]),
  bass: () => curves([-0.26, 2.56], [[-0.32, 2.74, -0.46, 2.76, -0.44, 2.96], [-0.4, 3.4, -0.34, 3.72, -0.06, 3.86], [0.2, 3.94, 0.38, 3.8, 0.32, 3.6], [0.26, 3.4, 0.1, 3.3, 0.14, 3.0], [0.16, 2.8, 0.27, 2.74, 0.26, 2.56]]),
};

function pickup(kit, y, { width, height, magnets, tone = 0, turn = 0 }) {
  kit.frame({ at: [0, y, 0.16], turn: [0, 0, turn] }, () => {
    kit.add(plate(roundedRect(width, height, height * 0.35), 0.05, 0.012, 6), { tone });
    magnets.forEach(([x, dy]) => kit.add(rod(0.022, 0.02, 12), { at: [x, dy, 0.075], turn: facing, tone: 1 }));
    // The copper coil under the cover, visible through the glass.
    range(7, (index) => kit.wire([[-width / 2 + 0.05, -height * 0.32, -0.02 - index * 0.018], [width / 2 - 0.05, -height * 0.32, -0.02 - index * 0.018], [width / 2 - 0.05, height * 0.32, -0.02 - index * 0.018], [-width / 2 + 0.05, height * 0.32, -0.02 - index * 0.018]], { closed: true, tone: 0.2 }));
    [-1, 1].forEach((side) => kit.add(rod(0.016, 0.02, 8), { at: [side * (width / 2 + 0.035), 0, 0.02], turn: facing, tone: 1 }));
  });
}

function knob(kit, x, y, z = 0.17, size = 1) {
  kit.frame({ at: [x, y, z], scale: size }, () => {
    kit.add(rod(0.1, 0.05, 28, 0.094), { at: [0, 0, 0.02], turn: facing, tone: 0, edges: 8 });
    kit.add(rod(0.072, 0.07, 28, 0.066), { at: [0, 0, 0.075], turn: facing, tone: 0, edges: 50 });
    kit.add(box(0.012, 0.055, 0.008), { at: [0, 0.03, 0.115], tone: 1, edges: false });
    // The control it turns, inside the body.
    kit.add(rod(0.075, 0.07, 16), { at: [0, 0, -0.14], turn: facing });
    range(3, (leg) => kit.add(box(0.012, 0.07, 0.006), { at: [(leg - 1) * 0.04, -0.1, -0.14], tone: 1, edges: false }));
  });
}

function buildElectric(kind) {
  const kit = new Kit();
  const bass = kind === "bass";
  const metal = kind === "metal";
  const strings = bass ? 4 : 6;
  const topY = 2.56;
  const bottomY = -1.26;
  // Low E comes first and sits on the right of the upright model, so it is the top string once the neck points left.
  const stringXs = range(strings, (index) => ((strings - 1) / 2 - index) * (bass ? 0.12 : 0.085));
  const fretY = (fret) => topY - (topY - bottomY) * (1 - 2 ** (-fret / 12));

  const outline = bodies[kind]();
  kit.add(plate(outline, 0.17, 0.05), { at: [0, 0, -0.1], edges: 40 });
  // White binding around the edge, front side.
  const rim = outline.getPoints(24).map(({ x, y }) => new THREE.Vector3(x, y, 0));
  kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true, "centripetal"), 170, whiteShare[kind].binding, 7, true), { at: [0, 0, 0.09], scale: [1.02, 1.02, 1], tone: 1, edges: false });
  // Layers of the body, like a scan of the real one.
  const silhouette = outline.getPoints(16).map(({ x, y }) => [x, y]);
  [0.94, 0.86].forEach((share, index) => [-0.06, 0.03].forEach((z) => kit.wire(silhouette.map(([x, y]) => [x * share, -0.85 + (y + 0.85) * share, z + index * 0.02]), { closed: true })));
  kit.add(plate(guards[kind](), 0.018, 0.006), { at: [0, 0, 0.125], tone: 1, lineTone: 0.2, edges: 40 });
  const screws = metal ? [[-0.6, -0.3], [-0.72, -1.15], [0.62, -1.18], [0.64, -0.3], [0.7, 0.2]] : [[-0.68, 0.06], [-0.58, -0.48], [-0.84, -1.2], [-0.56, -1.66], [0.5, -0.98], [0.64, -0.4], [0.74, 0.24]];
  screws.forEach(([x, y]) => kit.add(rod(0.02, 0.012, 10), { at: [x, y, 0.158], turn: facing, tone: 0, edges: 60 }));

  // Neck: rounded back, fingerboard, frets, inlays, and the steel rod inside that keeps it straight.
  const neckLength = 2.62;
  kit.add(new THREE.CylinderGeometry(0.225, 0.255, neckLength, 18, 1, false, quarter, Math.PI), { at: [0, 1.27, 0.09], scale: [1, 1, 0.72], edges: 60 });
  kit.add(box(0.47, neckLength + 0.02, 0.045), { at: [0, 1.27, 0.115] });
  kit.wire([[0, topY + 0.18, 0.02], [0, -0.04, 0.02]], { tone: 0.6 });
  kit.wire([[0.012, topY + 0.18, 0.02], [0.012, -0.04, 0.02]], { tone: 0.6 });
  range(metal ? 24 : 21, (index) => fretY(index + 1)).filter((y) => y > 0).forEach((y) => {
    kit.add(new THREE.CapsuleGeometry(0.0095, 0.45, 2, 6), { at: [0, y, 0.142], turn: [0, 0, quarter], tone: 1, edges: false });
  });
  [3, 5, 7, 9, 12, 15, 17].forEach((fret) => {
    const y = (fretY(fret) + fretY(fret - 1)) / 2;
    const dots = fret === 12 ? [-0.1, 0.1] : [0];
    if (metal) kit.add(new THREE.CylinderGeometry(0.001, 0.09, 0.14, 3), { at: [0, y, 0.142], scale: [1, 1, 0.04], tone: 1 });
    else dots.forEach((x) => kit.add(rod(0.03, 0.008, 18), { at: [x, y, 0.14], turn: facing, tone: 1 }));
    kit.add(ball(0.012, 8), { at: [0.24, y, 0.11], tone: 1, edges: false });
  });
  kit.add(box(0.48, 0.05, 0.05), { at: [0, topY + 0.02, 0.15], tone: 1 });

  // Head, with a post, gear housing and button for every string.
  kit.add(plate(heads[kind](), 0.075, 0.015), { at: [0, 0, 0.0], tone: whiteShare[kind].head, lineTone: 0, edges: 36 });
  const posts = stringXs.map((x, index) => {
    const step = strings - 1 - index;
    return [-0.24 + step * (metal ? 0.035 : 0.045), 2.84 + (bass ? 0.23 : 0.125) * (strings - 1 - step) + (metal ? 0.04 : 0)];
  });
  posts.forEach(([x, y]) => {
    const size = bass ? 1.6 : 1;
    kit.add(rod(0.03 * size, 0.09, 14), { at: [x, y, 0.14], turn: facing, tone: 1 });
    kit.add(rod(0.05 * size, 0.016, 6), { at: [x, y, 0.1], turn: facing, tone: 0 });
    kit.add(box(0.1 * size, 0.075 * size, 0.06), { at: [x - 0.04, y, -0.035] });
    kit.add(rod(0.011, 0.2, 8), { at: [x - 0.16, y, -0.035], turn: [0, 0, quarter], tone: 1, edges: false });
    kit.add(ball(0.05 * size, 12), { at: [x - 0.29, y, -0.035], scale: [1.1, 0.75, 0.35], tone: 1, edges: false });
  });

  // Strings, thicker toward low E. Each bends in many places, so it can visibly vibrate.
  stringXs.forEach((x, index) => {
    const radius = (bass ? 0.0105 : 0.0062) * (1 + (strings - 1 - index) * 0.13);
    const move = [bass ? 0.05 : 0.04, 0, 0];
    kit.add(new THREE.CylinderGeometry(radius, radius, topY - bottomY, 5, 40), { at: [x, (topY + bottomY) / 2, 0.215], tone: 1, id: index + 1, move, edges: false });
    kit.wire(range(41, (step) => [x, topY + (bottomY - topY) * step / 40, 0.215 + radius]), { tone: 1, id: index + 1, move });
    kit.wire([[x, topY, 0.2], [posts[index][0], posts[index][1], 0.16]], { tone: 1 });
  });

  const spots = (width, dy = 0) => stringXs.map((x) => [x * width, dy]);
  if (metal) {
    [-0.2, -0.88].forEach((y) => pickup(kit, y, { width: 0.66, height: 0.3, magnets: [...spots(1, 0.07), ...spots(1, -0.07)] }));
  } else if (bass) {
    pickup(kit, -0.44, { width: 0.4, height: 0.2, magnets: [[-0.18, 0], [-0.06, 0]] });
    kit.frame({ at: [0.18, 0.14, 0] }, () => pickup(kit, -0.44, { width: 0.4, height: 0.2, magnets: [[-0.06, 0], [0.06, 0]] }));
    pickup(kit, -0.92, { width: 0.72, height: 0.14, magnets: spots(1) });
  } else {
    pickup(kit, -0.12, { width: 0.64, height: 0.15, magnets: spots(1) });
    pickup(kit, -0.5, { width: 0.64, height: 0.15, magnets: spots(1) });
    pickup(kit, -0.92, { width: 0.66, height: 0.15, magnets: spots(1), turn: -0.13 });
  }

  // Bridge: a plate, one saddle and one screw per string, and a tremolo arm on the guitars.
  kit.add(plate(roundedRect(bass ? 0.72 : 0.68, 0.32, 0.03), 0.03, 0.008, 5), { at: [0, bottomY - 0.08, 0.14] });
  stringXs.forEach((x) => {
    kit.add(box(0.062, 0.13, 0.05), { at: [x, bottomY - 0.02, 0.195], tone: 1 });
    kit.add(rod(0.008, 0.13, 6), { at: [x, bottomY - 0.15, 0.19], tone: 1, edges: false });
    kit.add(rod(0.016, 0.02, 10), { at: [x, bottomY - 0.215, 0.18], turn: facing, tone: 1, edges: false });
  });
  if (!bass) {
    kit.add(cable([[-0.3, bottomY - 0.14, 0.18], [-0.38, bottomY - 0.02, 0.3], [-0.42, -0.72, 0.36], [-0.4, -0.3, 0.33]], 0.014), { tone: 1, edges: false });
    kit.add(ball(0.03, 10), { at: [-0.4, -0.28, 0.33], tone: 1, edges: false });
    // The springs that pull against the strings, inside the back.
    [-0.12, 0, 0.12].forEach((x) => kit.wire(range(80, (step) => [x + Math.cos(step * 0.9) * 0.028, -1.15 + step * 0.0095, -0.05 + Math.sin(step * 0.9) * 0.028]), { tone: 0.4 }));
  }
  const knobs = metal ? [[-0.78, -1.5], [-0.58, -1.4]] : bass ? [[-0.72, -1.12], [-0.76, -1.38], [-0.62, -1.6]] : [[-0.66, -1.02], [-0.72, -1.3], [-0.62, -1.55]];
  knobs.forEach(([x, y]) => knob(kit, x, y, 0.16, 0.9));
  kit.add(box(0.03, 0.2, 0.012), { at: [-0.5, -0.86, 0.155], turn: [0, 0, -0.4], tone: 0 });
  kit.add(rod(0.012, 0.1, 8, 0.02), { at: [-0.5, -0.86, 0.2], turn: [quarter - 0.4, 0, 0], tone: 1 });
  // Wiring from the controls to the pickups and the socket.
  knobs.forEach(([x, y], index) => kit.add(cable([[x, y, 0.02], [x * 0.7, y + 0.25, -0.02], [-0.12 + index * 0.1, -0.7, 0], [-0.05 + index * 0.05, -0.15, 0.06]], 0.01), { edges: false, tone: 0.3 }));
  const socket = metal ? [-1.12, -1.86] : [-0.9 * (bass ? 1.05 : 1), -1.6];
  kit.add(hoop(0.05, 0.016, 20), { at: [...socket, 0.14], tone: 1 });
  kit.add(rod(0.03, 0.12, 12), { at: [...socket, 0.06], turn: facing });
  [[0, metal ? -1.52 : -1.98], metal ? [1.1, 0.92] : [0.9 * (bass ? 1.05 : 1), bass ? 0.8 : 0.56]].forEach(([x, y]) => kit.add(turned([[0.02, 0], [0.02, 0.05], [0.045, 0.07], [0.045, 0.09], [0, 0.1]], 16), { at: [x, y, 0], turn: [0, 0, y < 0 ? Math.PI : -0.4], tone: 1 }));
  return { parts: kit.build(), string: [topY, bottomY], data: { stringXs, topY, bottomY } };
}

const isBlackKey = (index) => [1, 3, 6, 8, 10].includes(index % 12);

// A keyboard tilted toward the player. key.edges holds each key's left and right side in semitones.
const deckPlace = { at: [0, -0.5, 0.3], turn: [0.95, 0, 0] };
export function addKeyboard(kit, count, step, length, hammers) {
  const start = -step * (count - 1) / 2;
  const keys = range(count, (index) => {
    const sharp = isBlackKey(index);
    const left = sharp || !index ? -0.5 : isBlackKey(index - 1) ? -1 : -0.5;
    const right = sharp || index === count - 1 ? 0.5 : isBlackKey(index + 1) ? 1 : 0.5;
    return { sharp, edges: [left, right] };
  });
  kit.frame(deckPlace, () => {
    keys.forEach(({ sharp, edges: [left, right] }, index) => {
      const depth = sharp ? length * 0.6 : length;
      const width = (right - left) * step * (sharp ? 0.8 : 0.94);
      const x = start + (index + (left + right) / 2) * step;
      kit.add(box(width, sharp ? 0.13 : 0.08, depth), { at: [x, sharp ? 0.095 : 0, (depth - length) / 2], tone: sharp ? 0 : 1, lineTone: sharp ? 0.7 : 0, id: index + 1, move: [0, sharp ? -0.055 : -0.06, 0] });
      if (!hammers) return;
      // Felt hammers behind the keys jump when a key goes down.
      kit.add(rod(0.006, 0.3, 5), { at: [x, 0.16, -length / 2 - 0.16], turn: [1.1, 0, 0], id: index + 1, move: [0, 0.14, -0.05], edges: false });
      kit.add(box(step * 0.55, 0.05, 0.07), { at: [x, 0.24, -length / 2 - 0.29], tone: 1, id: index + 1, move: [0, 0, 0.16], edges: 40 });
    });
    kit.add(box(count * step + 0.12, 0.05, length + 0.05), { at: [0, -0.09, 0] });
    range(count, (index) => kit.wire([[start + index * step, -0.055, -length / 2], [start + index * step, -0.055, length / 2]], { tone: 0 }));
  });
  return { keys, keyCount: count, keyStart: start, keyStep: step, keyLength: length, deck: deckPlace };
}

function buildSynth() {
  const kit = new Kit();
  const width = 4.55;
  // Case: a sloped control panel, a lower shelf, and solid cheeks at both ends.
  kit.add(plate(roundedRect(width, 1.16, 0.06), 0.05, 0.02, 6), { at: [0, 0.62, -0.04], turn: [-0.16, 0, 0] });
  kit.add(plate(roundedRect(width, 0.92, 0.06), 0.14, 0.02, 6), { at: [0, -0.62, -0.36] });
  [-1, 1].forEach((side) => {
    const cheek = curves([0, 0], [[0, 0.98], [0.5, 1.22], [0.72, 1.2], [1.1, 0.2], [1.1, 0]]);
    kit.add(plate(cheek, 0.1, 0.015), { at: [side * (width / 2 + 0.06) - 0.05, -1.05, 0.72], turn: [0, quarter, 0], tone: 0, lineTone: 0.5 });
  });
  kit.frame({ at: [0, 0.62, 0.035], turn: [-0.16, 0, 0] }, () => {
    // White faceplate under the controls.
    const faceplate = whiteShare.synth.panel;
    kit.add(plate(roundedRect(width - 0.12, faceplate, 0.04), 0.008, 0.004, 5), { at: [0, 0.53 - faceplate / 2, -0.012], tone: 1, lineTone: 0 });
    // Screen. The renderer draws the live waveform inside it.
    kit.add(plate(roundedRect(1.24, 0.6, 0.04), 0.015, 0.008, 5), { at: [-1.42, 0.16, 0], tone: 0, lineTone: 1 });
    range(7, (index) => kit.wire([[-2.0 + index * 0.193, -0.1, 0.035], [-2.0 + index * 0.193, 0.42, 0.035]], { tone: 0 }));
    range(4, (index) => kit.wire([[-2.0, -0.04 + index * 0.135, 0.035], [-0.84, -0.04 + index * 0.135, 0.035]], { tone: 0 }));
    // Two rows of knobs, each with a scale around it.
    range(14, (index) => [-0.56 + (index % 7) * 0.27, index < 7 ? 0.36 : 0.06]).forEach(([x, y], index) => {
      const angle = 2.3 - ((index * 0.37) % 1) * 4.6;
      kit.add(rod(0.075, 0.035, 26, 0.07), { at: [x, y, 0.02], turn: facing, tone: 0, lineTone: 1, edges: 60 });
      kit.add(rod(0.05, 0.09, 26, 0.045), { at: [x, y, 0.07], turn: facing, tone: 0, lineTone: 1, edges: 60 });
      kit.add(box(0.014, 0.05, 0.01), { at: [x - Math.sin(angle) * 0.026, y + Math.cos(angle) * 0.026, 0.12], turn: [0, 0, angle], tone: 1, edges: false });
      kit.wire(range(11, (tick) => 2.3 - tick * 0.46).flatMap((at) => [0.092, tickLength(at)].map((radius) => [x - Math.sin(at) * radius, y + Math.cos(at) * radius, 0.012])), { loose: true, tone: 0 });
    });
    // Sliders in their slots.
    range(6, (index) => 1.5 + index * 0.13).forEach((x, index) => {
      kit.add(box(0.022, 0.5, 0.01), { at: [x, 0.2, 0.012] });
      range(6, (tick) => kit.wire([[x - 0.036, -0.02 + tick * 0.088, 0.012], [x - 0.018, -0.02 + tick * 0.088, 0.012]], { tone: 0 }));
      kit.add(box(0.085, 0.05, 0.06), { at: [x, 0.02 + ((index * 0.43) % 1) * 0.36, 0.04], tone: 0, lineTone: 1 });
    });
    range(16, (index) => kit.add(plate(roundedRect(0.19, 0.12, 0.018), 0.03, 0.006, 3), { at: [-1.94 + index * 0.2587, -0.32, 0], tone: index % 4 ? 0 : 1, lineTone: index % 4 ? 0.4 : 0 }));
    range(16, (index) => kit.add(rod(0.012, 0.01, 8), { at: [-1.94 + index * 0.2587, -0.22, 0.01], turn: facing, tone: 1, edges: false }));
    range(9, (index) => kit.add(hoop(0.03, 0.01, 16), { at: [-1.94 + index * 0.14, 0.52, 0.02], tone: 1, edges: false }));
  });
  // Circuit board behind the panel: chips with legs, capacitors and tracks, seen through the case.
  kit.frame({ at: [0, 0.62, -0.2], turn: [-0.16, 0, 0] }, () => {
    kit.add(box(4.2, 0.95, 0.02), {});
    range(9, (index) => [-1.9 + index * 0.47, index % 2 ? 0.22 : -0.12]).forEach(([x, y], index) => {
      const wide = index % 3 === 0 ? 0.34 : 0.22;
      kit.add(box(wide, 0.13, 0.05), { at: [x, y, 0.035], lineTone: 0.5 });
      kit.wire(range(Math.round(wide / 0.035), (leg) => x - wide / 2 + 0.02 + leg * 0.035).flatMap((leg) => [[leg, y - 0.065, 0.03], [leg, y - 0.1, 0.012], [leg, y + 0.065, 0.03], [leg, y + 0.1, 0.012]]), { loose: true, tone: 0.8 });
      kit.wire([[x + wide / 2, y, 0.012], [x + 0.26, y, 0.012], [x + 0.32, y ? -y * 0.6 : 0, 0.012], [x + 0.47, -y * 0.6, 0.012]], { tone: 0.2 });
      kit.add(rod(0.03, 0.07, 12), { at: [x, y > 0 ? -0.2 : 0.28, 0.045], turn: facing, tone: 0.4 });
    });
  });
  // Pitch and modulation wheels.
  [-2.12, -2.0].forEach((x) => {
    kit.add(box(0.075, 0.34, 0.03), { at: [x - 0.04, -0.22, 0.05] });
    kit.add(rod(0.12, 0.045, 30), { at: [x - 0.04, -0.22, 0.02], turn: [0, 0, quarter], tone: 1, lineTone: 0, edges: 8 });
  });
  const data = addKeyboard(kit, 25, 0.164, 0.95, false);
  return { parts: kit.build(), data, wave: { at: [-1.42, 0.78, 0.04], turn: [-0.16, 0, 0], width: 1.12, height: 0.42 } };
}

const tickLength = (angle) => Math.abs(angle) < 0.01 || Math.abs(angle) > 2.2 ? 0.125 : 0.11;

function buildPiano() {
  const kit = new Kit();
  const width = 4.85;
  // The grand's curved case lies behind the keys, tipped toward the viewer so the strings inside can be seen.
  const rim = curves([-2.42, 0], [[-2.42, 1.5], [-2.42, 2.9, -1.5, 3.35, -0.75, 3.1], [0.1, 2.8, 0.1, 1.9, 0.9, 1.65], [1.8, 1.4, 2.42, 1.35, 2.42, 0.5], [2.42, 0]]);
  const bed = { at: [0, 0.32, -0.1], turn: [-0.98, 0, 0] };
  const outline = rim.getPoints(20).map(({ x, y }) => [x, y]);
  const depthAt = (x) => {
    let best = 0;
    for (let index = 1; index < outline.length; index += 1) {
      const [[ax, ay], [bx, by]] = [outline[index - 1], outline[index]];
      if ((x - ax) * (x - bx) <= 0 && ax !== bx) best = Math.max(best, ay + (by - ay) * (x - ax) / (bx - ax));
    }
    return best;
  };
  kit.frame(bed, () => {
    const wall = (from, to, share, tone) => {
      const geometry = new THREE.BufferGeometry();
      const corners = outline.map(([x, y]) => [x * share, y * share]);
      const faces = corners.slice(1).flatMap(([x, y], index) => {
        const [px, py] = corners[index];
        return [px, py, from, x, y, from, x, y, to, px, py, from, x, y, to, px, py, to];
      });
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(faces, 3));
      geometry.computeVertexNormals();
      kit.add(geometry, { tone, edges: false });
      [from, to].forEach((z) => kit.wire(corners.map(([x, y]) => [x, y, z]), { tone: 0.35 }));
    };
    wall(0, 0.34, 1, 0);
    wall(0.02, 0.34, 0.965, 0);
    kit.add(plate(rim, 0.02), { at: [0, 0, -0.02], edges: false });
    // The soundboard's ribs and the iron frame above it.
    range(8, (index) => -2 + index * 0.55).forEach((x) => kit.wire([[x, 0.1, 0.03], [x + 0.35, Math.max(0.2, depthAt(x) - 0.25), 0.03]], { tone: 0 }));
    [-1.9, -1.1, -0.2, 0.8, 1.8].forEach((x) => {
      const reach = Math.max(0.4, depthAt(x) - 0.12);
      kit.add(box(0.06, reach - 0.14, 0.05), { at: [x, 0.14 + (reach - 0.14) / 2, 0.24], tone: 1, lineTone: 0.2 });
    });
    kit.add(box(4.5, 0.12, 0.05), { at: [0, 0.2, 0.24], tone: 1, lineTone: 0.2 });
    // One string per key, with its tuning pin. It rings with the key.
    range(36, (index) => -2.2 + index * 4.4 / 35).forEach((x, index) => {
      const reach = Math.max(0.45, depthAt(x) - 0.16);
      kit.wire([[x, 0.16, 0.2], [x, reach, 0.2]], { tone: 1, id: index + 1 });
      kit.wire([[x + 0.025, 0.16, 0.2], [x + 0.025, reach, 0.2]], { tone: 0.3, id: index + 1 });
      kit.add(rod(0.012, 0.09, 6), { at: [x, 0.2 + (index % 2) * 0.05, 0.3], turn: facing, tone: 1, edges: false });
      kit.add(box(0.07, 0.1, 0.05), { at: [x, 0.42, 0.27], id: index + 1, move: [0, 0, 0.07] });
    });
  });
  // Fallboard, music desk, cheek blocks and key slip around the keys.
  kit.add(plate(roundedRect(width, 0.34, 0.03), 0.05, 0.012, 4), { at: [0, 0.2, 0.02], turn: [-0.2, 0, 0], tone: 0, lineTone: 0.5 });
  const board = whiteShare.piano.board;
  kit.add(plate(roundedRect(width * board, 0.2, 0.03), 0.02, 0.006, 4), { at: [0, 0.2, 0.08], turn: [-0.2, 0, 0], tone: 1, lineTone: 0 });
  kit.frame({ at: [0, 0.74, -0.12], turn: [-0.3, 0, 0] }, () => {
    kit.add(plate(roundedRect(1.9, 0.56, 0.06), 0.03, 0.01, 6), { tone: 1, lineTone: 0.2 });
    range(5, (index) => kit.wire([[-0.8, 0.16 - index * 0.045, 0.05], [0.8, 0.16 - index * 0.045, 0.05]], { tone: 0 }));
    range(5, (index) => kit.wire([[-0.8, -0.08 - index * 0.03, 0.05], [0.8, -0.08 - index * 0.03, 0.05]], { tone: 0 }));
    kit.add(box(2.0, 0.05, 0.12), { at: [0, -0.3, 0.05], tone: 1 });
  });
  [-1, 1].forEach((side) => kit.add(plate(roundedRect(0.17, 0.86, 0.03), 0.26, 0.012, 4), { at: [side * (width / 2 - 0.04), -0.5, 0.05], turn: [-0.6, 0, 0], lineTone: 0.4 }));
  kit.add(plate(roundedRect(width, 0.2, 0.03), 0.07, 0.012, 4), { at: [0, -1.02, 0.6], lineTone: 0.4 });
  kit.add(plate(roundedRect(width * board, 0.12, 0.03), 0.012, 0.004, 4), { at: [0, -1.02, 0.69], tone: 1, lineTone: 0 });
  // Legs and the three pedals.
  [-2.0, 2.0].forEach((x) => kit.add(turned([[0.05, -0.62], [0.09, -0.56], [0.07, -0.5], [0.12, -0.1], [0.15, 0]], 18), { at: [x, -1.12, 0.2], lineTone: 0.3, edges: 40 }));
  kit.add(box(0.5, 0.05, 0.1), { at: [0, -1.6, 0.25] });
  [-0.14, 0, 0.14].forEach((x) => kit.add(ball(0.06, 12), { at: [x, -1.66, 0.36], scale: [0.7, 0.3, 1.6], tone: 1, edges: false }));
  [-0.2, 0.2].forEach((x) => kit.add(rod(0.016, 0.5, 8), { at: [x, -1.34, 0.22], tone: 1, edges: false }));
  const data = addKeyboard(kit, 36, 0.128, 1.0, true);
  return { parts: kit.build(), data };
}

function drum(kit, { id, radius, depth, at, turn = [0, 0, 0], lugs = 8 }) {
  kit.frame({ at, turn }, () => {
    const move = [0, 0, -0.05];
    kit.add(new THREE.CylinderGeometry(radius, radius, depth, 56, 1, true), { turn: facing, edges: false, id });
    [-0.28, 0, 0.28].forEach((share) => kit.wire(circle(radius * 1.004, depth * share), { closed: true }));
    [depth / 2, -depth / 2].forEach((z) => kit.add(hoop(radius * 1.045, 0.028), { at: [0, 0, z], tone: 0, lineTone: 0.5, edges: 70, id }));
    // Front skin with the rings a hologram scan would trace on it.
    kit.add(rod(radius * 0.985, 0.012, 56), { at: [0, 0, depth / 2 + 0.018], turn: facing, tone: 1, lineTone: 0.2, id, move, edges: 60 });
    [0.86, 0.62, 0.36, 0.14].forEach((share) => kit.wire(circle(radius * share, depth / 2 + 0.03), { closed: true, tone: 0, id, move }));
    range(lugs, (index) => index / lugs * Math.PI * 2 + 0.2).forEach((angle) => {
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      kit.add(box(0.07, 0.055, depth * 0.34), { at: [x * (radius + 0.035), y * (radius + 0.035), depth * 0.1], turn: [0, 0, angle], tone: 1, lineTone: 0 });
      kit.add(rod(0.011, depth * 0.62, 6), { at: [x * (radius + 0.05), y * (radius + 0.05), depth * 0.26], turn: facing, tone: 1, edges: false });
      kit.add(rod(0.024, 0.03, 6), { at: [x * (radius + 0.05), y * (radius + 0.05), depth / 2 + 0.045], turn: facing, tone: 1 });
    });
  });
}

function cymbal(kit, { id, radius, at, tilt, pair = false }) {
  const profile = [[0, 0.075], [radius * 0.1, 0.07], [radius * 0.19, 0.035], [radius * 0.6, 0.012], [radius, -0.035], [radius, -0.045], [radius * 0.6, 0], [radius * 0.19, 0.022], [0, 0.06]];
  kit.frame({ at, turn: [tilt, 0, 0] }, () => {
    const move = [0, -0.05, 0];
    kit.add(turned(profile, 64), { id, move, tone: 0, edges: 50 });
    // Lathe grooves. On a real cymbal they are what catches the light.
    range(11, (index) => 0.26 + index * 0.068).forEach((share, index) => kit.wire(circle(radius * share, 0, 64).map(([x, z]) => [x, 0.03 - share * 0.055, z]), { closed: true, tone: index % 3 ? 0.1 : 1, id, move }));
    if (pair) kit.add(turned(profile, 64), { at: [0, -0.1, 0], turn: [Math.PI, 0, 0], id, edges: 50 });
    kit.add(rod(0.035, 0.05, 12), { at: [0, 0.1, 0], tone: 1 });
    kit.add(box(0.11, 0.035, 0.02), { at: [0, 0.145, 0], tone: 1 });
  });
}

function stand(kit, x, top, z, foot = -1.72) {
  const at = (y) => [x, y, z];
  const height = top - foot - 0.35;
  kit.add(rod(0.017, height, 10), { at: at(top - height / 2), tone: 0, lineTone: 0.4, edges: 60 });
  kit.add(rod(0.03, height * 0.55, 12), { at: at(foot + 0.35 + height * 0.275), edges: 60 });
  [0.45, 0.8].forEach((share) => {
    kit.add(rod(0.045, 0.07, 12), { at: at(foot + 0.35 + height * share * 0.6), tone: 1, lineTone: 0 });
    kit.add(box(0.09, 0.03, 0.02), { at: [x + 0.08, foot + 0.35 + height * share * 0.6, z], tone: 1 });
  });
  range(3, (index) => index / 3 * Math.PI * 2 + 0.5).forEach((angle) => {
    const reach = [Math.cos(angle) * 0.36, Math.sin(angle) * 0.36];
    kit.wire([[x, foot + 0.55, z], [x + reach[0], foot, z + reach[1]]], { tone: 0 });
    kit.add(cable([[x, foot + 0.5, z], [x + reach[0] * 0.5, foot + 0.27, z + reach[1] * 0.5], [x + reach[0], foot, z + reach[1]]], 0.014), { edges: false });
    kit.add(ball(0.03, 8), { at: [x + reach[0], foot, z + reach[1]], tone: 1, edges: false });
  });
}

export const drumIds = ["kick", "snare", "tom", "floor", "cymbal", "hat"];

function buildDrums() {
  const kit = new Kit();
  const drums = [
    { id: "kick", radius: 0.77, depth: 0.72, at: [0, -0.78, 0.4], lugs: 10 },
    { id: "snare", radius: 0.48, depth: 0.26, at: [-1.06, 0.12, 0.55], turn: [-0.3, 0.12, 0] },
    { id: "tom", radius: 0.42, depth: 0.4, at: [-0.4, 0.72, 0.3], turn: [-0.18, 0.08, 0], lugs: 6 },
    { id: "floor", radius: 0.5, depth: 0.46, at: [0.6, 0.6, 0.28], turn: [-0.18, -0.1, 0] },
  ];
  drums.forEach((item) => drum(kit, { ...item, id: drumIds.indexOf(item.id) + 1 }));
  cymbal(kit, { id: 5, radius: 0.78, at: [1.42, 1.28, 0.13], tilt: 0.72 });
  cymbal(kit, { id: 6, radius: 0.52, at: [-1.66, 1.05, 0.1], tilt: 0.72, pair: true });
  stand(kit, 1.42, 1.24, 0.05);
  stand(kit, -1.66, 1.0, 0.02);
  stand(kit, -1.06, -0.12, 0.25);
  // Snare wires, and the rods that hold the tom above the kick.
  range(12, (index) => kit.wire([[-1.24 + index * 0.033, -0.12, 0.44], [-1.24 + index * 0.033, 0.36, 0.36]], { tone: 0.7 }));
  [-0.24, 0.24].forEach((x) => kit.add(cable([[x * 0.5, -0.02, 0.2], [x, 0.25, 0.15], [x * 1.5, 0.5, 0.15]], 0.026), { tone: 1, edges: false }));
  range(3, (index) => 0.6 + (index - 1) * 0.44).forEach((x) => kit.add(rod(0.015, 1.5, 8), { at: [x, -0.72, 0.1], tone: 1, edges: false }));
  // Kick pedal: the beater swings when the kick sounds.
  kit.add(box(0.2, 0.03, 0.5), { at: [0, -1.68, 1.02], turn: [0.22, 0, 0], tone: 1, lineTone: 0 });
  kit.add(rod(0.014, 0.62, 8), { at: [0.02, -1.32, 0.86], turn: [0.12, 0, 0], tone: 1, id: 1, move: [0, 0, -0.05], edges: false });
  kit.add(ball(0.07, 12), { at: [0.02, -1.0, 0.84], tone: 1, id: 1, move: [0, 0, -0.08], edges: false });
  [-1, 1].forEach((side) => kit.add(rod(0.014, 0.62, 8), { at: [side * 0.8, -1.42, 0.3], turn: [0, 0, side * 0.42], edges: false, tone: 1 }));
  const pads = [
    ...drums.map(({ id, radius, depth, at }) => ({ id, position: [at[0], at[1], at[2] + depth / 2 + 0.03], radius })),
    // Cymbals are seen at an angle, so they are wider than they are tall.
    { id: "cymbal", position: [1.42, 1.28, 0.2], radius: 0.78, flat: 0.66 }, { id: "hat", position: [-1.66, 1.05, 0.15], radius: 0.52, flat: 0.75 },
  ];
  return { parts: kit.build(), data: { ids: drumIds, pads } };
}

export const builders = {
  guitar: () => buildElectric("guitar"), metal: () => buildElectric("metal"), bass: () => buildElectric("bass"),
  synth: buildSynth, piano: buildPiano, drums: buildDrums,
  dholak: () => buildDholak(), tabla: () => buildTabla(), sitar: () => buildSitar(), harmonium: () => buildHarmonium(),
};
