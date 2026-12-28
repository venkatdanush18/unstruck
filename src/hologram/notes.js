// Music symbols as small holograms. One appears where a note was played, as big as the note is loud, and drifts up through the air.
import * as THREE from "../../vendor/three/three.module.js";
import { ball, box, Kit, plate } from "./kit.js";
import { lightUp } from "./light.js";

// Few enough that a fast drum roll stays readable. A new note takes the place of the oldest.
const most = 12;
const gap = 140;
const { clamp } = THREE.MathUtils;

// 0 for the softest note the gestures can play, 1 for the hardest.
export const loudness = (velocity) => clamp((velocity - 0.42) / 0.83, 0, 1);
// Height of a symbol, where the picture is about 6.6 high.
export const noteSize = (velocity) => 0.36 + 0.94 * loudness(velocity) ** 1.3;

const part = { id: 1 };
const head = (kit, x, y) => kit.add(ball(0.5, 12), { ...part, at: [x, y, 0], turn: [0, 0, 0.42], scale: [0.45, 0.32, 0.28], tone: 1 });
const stem = (kit, x, bottom, top) => kit.add(box(0.07, top - bottom, 0.08), { ...part, at: [x, (bottom + top) / 2, 0], tone: 0.1, lineTone: 0.75 });
const flat = (points, bends) => {
  const shape = new THREE.Shape();
  shape.moveTo(...points);
  bends.forEach((bend) => (bend.length === 6 ? shape.bezierCurveTo(...bend) : shape.lineTo(...bend)));
  return plate(shape, 0.06, 0.008, 8);
};

const draw = {
  quarter(kit) {
    head(kit, -0.08, -0.36);
    stem(kit, 0.09, -0.32, 0.5);
  },
  eighth(kit) {
    head(kit, -0.18, -0.36);
    stem(kit, -0.01, -0.32, 0.5);
    kit.add(flat([0, 0.5], [[0.03, 0.26, 0.42, 0.2, 0.25, -0.16], [0.28, 0.04, 0.14, 0.1, 0, 0.16]]), { ...part, at: [0, 0, -0.03] });
  },
  pair(kit) {
    head(kit, -0.4, -0.4);
    head(kit, 0.24, -0.32);
    stem(kit, -0.23, -0.36, 0.4);
    stem(kit, 0.41, -0.28, 0.48);
    kit.add(flat([-0.26, 0.24], [[0.44, 0.32], [0.44, 0.52], [-0.26, 0.44]]), { ...part, at: [0, 0, -0.03] });
  },
  clef(kit) {
    const path = [[-0.12, -0.5], [-0.06, -0.61], [0.05, -0.6], [0.1, -0.48], [0.05, -0.1], [-0.04, 0.32], [0.0, 0.56], [0.09, 0.62], [0.13, 0.46], [0.02, 0.24], [-0.17, 0.06], [-0.27, -0.12], [-0.2, -0.3], [0.02, -0.37], [0.2, -0.27], [0.21, -0.1], [0.08, -0.01], [-0.06, -0.07], [-0.08, -0.2]];
    const curve = new THREE.CatmullRomCurve3(path.map(([x, y], index) => new THREE.Vector3(x, y, index < 8 ? 0.035 : -0.035)));
    kit.add(new THREE.TubeGeometry(curve, 90, 0.045, 8), { ...part, tone: 0.35, lineTone: 0.9, edges: 40 });
    kit.add(ball(0.095, 10), { ...part, at: [-0.12, -0.49, 0.035], tone: 1 });
    kit.add(ball(0.07, 10), { ...part, at: [-0.08, -0.2, -0.035], tone: 1 });
  },
};
const softShapes = ["quarter", "eighth", "pair"];
const loudShapes = ["pair", "clef", "eighth"];

export function createNotes(calm = false) {
  const group = new THREE.Group();
  const shapes = Object.fromEntries(Object.entries(draw).map(([name, build]) => {
    const kit = new Kit();
    build(kit);
    return [name, kit.build()];
  }));
  const wear = (look, { fill, line }) => {
    look.group.children.forEach((layer) => { layer.geometry = layer.isMesh ? fill : line; });
  };
  // Everything is built now, so that playing a note never has to build anything.
  const slots = Array.from({ length: most }, (_, index) => {
    const names = Object.keys(shapes);
    const look = lightUp(shapes[names[index % names.length]], { inside: 0.2 });
    // Drawn after the instrument, and in front of it.
    look.group.children.forEach((layer) => { layer.renderOrder += 20; });
    look.values.uFade.value = 0;
    group.add(look.group);
    return { look, alive: false, at: 0 };
  });
  let warm = false;
  let count = 0;

  const drop = (slot) => {
    slot.alive = false;
    slot.look.group.visible = false;
  };

  // x and y are where the note was played, on the plane the instrument stands on. top: the upper edge of the picture there.
  function raise(x, y, velocity, time, top = Infinity) {
    const alive = slots.filter((slot) => slot.alive);
    // One place sends up one symbol at a time. Two hands can each send their own.
    if (alive.some((slot) => time - slot.at < gap && Math.hypot(slot.x - x, slot.y - y) < 0.4)) return;
    const slot = slots.find((other) => !other.alive) || alive.reduce((oldest, other) => (other.at < oldest.at ? other : oldest));
    count += 1;
    const loud = loudness(velocity);
    const size = noteSize(velocity);
    const names = loud > 0.5 ? loudShapes : softShapes;
    wear(slot.look, shapes[names[count % names.length]]);
    Object.assign(slot, {
      alive: true, x, y, at: time, size, loud,
      life: 1700 + 900 * loud, // From high up there is less air above, so it stays in the picture until it has faded.
      climb: Math.max(0.45, Math.min(1.9 + 1.1 * loud, top - y - size * 1.1)),
      // Neighbors drift different ways, so they do not climb in one line.
      side: count % 2 ? 1 : -1, wander: 0.25 + (count * 0.618) % 1 * 0.5, phase: count * 2.4,
    });
  }

  // eye: how far the camera is from the instrument's plane.
  function update(time, eye) {
    for (const slot of slots) {
      // The first picture draws every shape at no brightness, so the graphics chip has them ready before the first note.
      if (!slot.alive) {
        slot.look.group.visible = !warm;
        continue;
      }
      const age = Math.max(0, time - slot.at) / slot.life;
      if (age >= 1) {
        drop(slot);
        continue;
      }
      const { look, side, phase, loud } = slot;
      const flow = calm ? 0 : 1 - (1 - age) ** 1.7;
      const swing = calm ? 0 : Math.min(1, age * 4);
      // Closer to the camera than any part of an instrument, swaying nearer and farther.
      const z = 2 + swing * 0.4 * Math.sin(age * 5 + phase);
      const nearer = (eye - z) / eye;
      const air = side * slot.wander * flow * 1.5 + swing * 0.16 * Math.sin(age * 9 + phase);
      const pop = calm ? 1 : Math.min(1, 0.35 + age * 9) + 0.18 * Math.sin(Math.min(1, age * 7) * Math.PI);
      look.group.visible = true;
      look.group.position.set((slot.x + air) * nearer, (slot.y + 0.3 + slot.size * 0.4 + slot.climb * flow) * nearer, z);
      look.group.scale.setScalar(slot.size * pop * nearer);
      look.group.rotation.set(swing * 0.22 * Math.sin(age * 6 + phase), swing * 0.85 * Math.sin(age * 6.5 + phase), side * -0.12 + swing * 0.2 * Math.sin(age * 5.2 + phase * 2));
      look.values.uTime.value = time % 1e6;
      look.values.uEnergy.value[1] = (0.35 + 0.65 * loud) * Math.max(0, 1 - age * 3.5);
      look.values.uFade.value = Math.min(1, (1 - age) * 2.2);
    }
    warm = true;
  }
  const clear = () => slots.forEach(drop);
  return { group, raise, update, clear, busy: () => slots.some(({ alive }) => alive) };
}
