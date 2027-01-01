// Draws the instrument holograms and tells play.js where their strings, keys and drums are on screen.
// The models are in src/hologram/models.js and the light in src/hologram/light.js.
import { neckAngle } from "./src/geometry.js";
import { createProjector, lightUp, playableParts } from "./src/hologram/light.js";
import { blend, createHand, poses } from "./src/hologram/hand.js";
import { builders } from "./src/hologram/models.js";
import { createNotes } from "./src/hologram/notes.js";
import { createStagecraft } from "./src/hologram/stagecraft.js";
import * as THREE from "./vendor/three/three.module.js";

const neckModes = new Set(["guitar", "metal", "bass", "sitar"]);
const { clamp } = THREE.MathUtils;
// Where the strumming hand plays, on the upright model. This point sits on the player's hip.
const strumY = -0.68;
const assemblyTime = 1050;
const pixelLimits = [2.8e6, 1.6e6, 1e6, 0.6e6];

// Building a model takes a moment, so the band, the launch screen, the stage and the Academy share one copy.
const built = new Map();
export const modelFor = (mode) => {
  if (!built.has(mode)) built.set(mode, builders[mode]());
  return built.get(mode);
};

// Builds the other instruments while nothing else is going on, so changing to one does not make the picture stand still.
let warming = false;
export function warmUp() {
  if (warming) return;
  warming = true;
  const later = window.requestIdleCallback ?? ((action) => window.setTimeout(action, 200));
  const next = () => {
    const mode = Object.keys(builders).find((name) => !built.has(name));
    if (!mode) return;
    modelFor(mode);
    later(next);
  };
  later(next);
}

export async function createInstrumentHologram(canvas, { teaching = false, musical = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  // Asking the graphics driver for its opinion on each shader makes the page wait for it.
  renderer.debug.checkShaderErrors = false;
  renderer.autoClear = false;
  const projector = createProjector(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  // The Academy guide sits in a small card, so its camera stands closer.
  camera.position.set(0, teaching ? -0.45 : 0, teaching ? 7.4 : 10.8);
  const visibleHeight = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The Academy guide and the launch screen play no notes.
  const notes = musical ? createNotes(calm) : null;
  if (notes) scene.add(notes.group);
  let empty = false;

  const models = {};
  let currentMode = "guitar";
  let detail = 0;
  let frameAt = 0;
  let assembleFrom = null;
  let assembling = false;
  let targetPose = null;
  let settled = false;
  let showcased = false;
  let teachingGesture = null;
  let guideHands = [];
  let handActs = [];
  let held = [];
  const tapped = new Map();
  const isNeck = () => neckModes.has(currentMode);

  function getModel(mode) {
    if (models[mode]) return models[mode];
    const { parts, string, data, wave } = modelFor(mode);
    const light = lightUp(parts, { string });
    const model = { ...light, data, targets: new Float32Array(playableParts) };
    model.stagecraft = createStagecraft(neckModes.has(mode) ? "neck" : "floor", { wave, strings: data.stringXs });
    light.group.add(model.stagecraft.group);
    scene.add(light.group);
    models[mode] = model;
    return model;
  }

  function resize() {
    const width = Math.max(1, canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, canvas.clientHeight || window.innerHeight);
    // Never more pixels than the computer draws in time. Light looks the same with fewer.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(pixelLimits[detail] / (width * height))));
    renderer.setSize(width, height, false);
    projector.resize(canvas.width, canvas.height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  // Smooth mode. 0 is everything, 3 is the least.
  function setDetail(level) {
    if (level === detail) return;
    detail = level;
    projector.smooth([4, 2, 0, 0][level]);
    for (const own of ownHands.values()) own.onlyBones(simpleHands());
    resize();
  }

  // Everything the first note needs, made before the player starts: shaders, both kinds of stage light, a hand.
  async function prepare() {
    for (const mode of ["guitar", "drums"]) getModel(mode).group.visible = mode === currentMode;
    const spare = createHand();
    spare.group.visible = false;
    scene.add(spare.group);
    await renderer.compileAsync(scene, camera);
    projector.render(scene, camera, 0);
    renderer.setRenderTarget(null);
    renderer.clear();
  }

  function screenToWorld(point, rect = canvas.getBoundingClientRect()) {
    const visibleWidth = visibleHeight * camera.aspect;
    return new THREE.Vector2(((point.x - rect.left) / rect.width - 0.5) * visibleWidth, (0.5 - (point.y - rect.top) / rect.height) * visibleHeight);
  }

  // Turns points on the model into page positions.
  function projection(frame) {
    const { group } = getModel(currentMode);
    group.updateMatrixWorld(true);
    const matrix = group.matrixWorld.clone();
    if (frame) matrix.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...frame.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...frame.turn)), new THREE.Vector3(1, 1, 1)));
    const rect = canvas.getBoundingClientRect();
    return (x, y, z) => {
      const world = new THREE.Vector3(x, y, z).applyMatrix4(matrix).project(camera);
      return { x: rect.left + (world.x + 1) * rect.width / 2, y: rect.top + (1 - world.y) * rect.height / 2 };
    };
  }

  function setInstrument(mode, { assemble = !calm } = {}) {
    currentMode = builders[mode] ? mode : "guitar";
    const model = getModel(currentMode);
    for (const [name, other] of Object.entries(models)) other.group.visible = name === currentMode;
    held = [];
    tapped.clear();
    targetPose = null;
    settled = false;
    model.targets.fill(0);
    model.values.uEnergy.value.fill(0);
    model.values.uPress.value.fill(0);
    model.stagecraft.setFretting([]);
    model.group.position.set(0, currentMode === "drums" ? 0.05 : 0, 0);
    model.group.rotation.set(0, 0, 0);
    model.group.scale.setScalar(0.82);
    assembling = assemble;
    assembleFrom = null;
    model.values.uBuild.value = assemble ? 0 : 1;
  }

  function setPose({ body, neck, center, shoulderSpan, side = 1 }) {
    if (teaching) return;
    const rect = canvas.getBoundingClientRect();
    const span = shoulderSpan / rect.height * visibleHeight;
    const lean = (x) => clamp(x / (visibleHeight * camera.aspect), -0.5, 0.5) * -0.34;
    if (isNeck()) {
      // Strings are as long as a real guitar's next to these shoulders. The length never follows the hand: sliding has to change the note.
      const scale = clamp(1.75 * span / 3.82, 0.5, 1.5);
      const hip = screenToWorld(body);
      const hand = neck && screenToWorld(neck);
      const wanted = hand && hand.distanceTo(hip) > scale * 0.7 ? neckAngle(hip, hand) * side : 1.2;
      const angle = clamp(wanted, 0.75, 1.75) * side;
      const offset = new THREE.Vector2(0, strumY * scale).rotateAround(new THREE.Vector2(), angle);
      targetPose = { x: hip.x - offset.x, y: hip.y - offset.y, angle, scale, side, lean: lean(hip.x) };
      return;
    }
    const at = screenToWorld(center);
    // Wide enough that neighboring keys and pads are further apart than a fingertip's tracking error.
    const [width, reach, top, bottom] = { piano: [4.9, 2.5, 0.9, 1.6], synth: [4.5, 2.2, 0.9, 1.45], drums: [4.6, 1.9, 1.75, 1.7], dholak: [4.9, 1.9, 1.6, 1.3], tabla: [4.7, 1.9, 1.3, 1.6], harmonium: [4.5, 2.2, 1.3, 1.45] }[currentMode];
    const scale = clamp(span * reach / width, 0.6, 1.5);
    // Keep the playable part inside the picture even when the player stands close or off to one side.
    const lowest = -visibleHeight / 2 + bottom * scale + 0.15;
    targetPose = { x: at.x, y: Math.max(lowest, Math.min(visibleHeight / 2 - top * scale, at.y)), angle: 0, scale, side: 1, lean: lean(at.x) * 0.6 };
  }

  function getStringSegments() {
    const { data } = getModel(currentMode);
    if (!data.stringXs) return [];
    const at = projection();
    return data.stringXs.map((x) => ({ start: at(x, data.topY, 0.215), end: at(x, data.bottomY, 0.215) }));
  }

  // Each key's box on screen.
  function getKeyTargets() {
    const { data } = getModel(currentMode);
    if (!data.keyCount) return [];
    const at = projection(data.deck);
    const x = (semitone) => data.keyStart + semitone * data.keyStep;
    const back = -data.keyLength / 2;
    return data.keys.map(({ sharp, edges }, index) => {
      const front = sharp ? back + data.keyLength * 0.6 : -back;
      const topLeft = at(x(index + edges[0]), 0.05, back);
      const bottomRight = at(x(index + edges[1]), 0.05, front);
      const point = at(x(index + (edges[0] + edges[1]) / 2), 0.05, (back + front) / 2);
      return { index, sharp, point, left: topLeft.x, right: bottomRight.x, top: topLeft.y, bottom: bottomRight.y };
    });
  }

  function getDrumTargets() {
    const { data } = getModel(currentMode);
    if (!data.pads) return [];
    const at = projection();
    return data.pads.map(({ id, position: [x, y, z], radius, flat = 1 }) => {
      const point = at(x, y, z);
      const reach = Math.max(26, Math.abs(at(x + radius, y, z).x - point.x) * (flat < 1 ? 0.98 : 1.1));
      return { id, point, radius: reach, height: reach * flat };
    });
  }

  // Drums: the nearest pad within reach. Keys: a sharp when the finger is over one, otherwise the natural in that column.
  // Fingers may overshoot the keys by half a key length, because players hover above and below them.
  // reach: 1 is the edge of a drum, more also counts near misses.
  function hitTest(point, targets = getKeyTargets(), reach = 1) {
    if (targets[0]?.left !== undefined) {
      const natural = targets.find((target) => !target.sharp);
      const margin = (natural.bottom - natural.top) * 0.5;
      const inside = (target, above, below) => point.x >= target.left && point.x < target.right && point.y >= target.top - above && point.y <= target.bottom + below;
      return targets.find((target) => target.sharp && inside(target, margin, 0)) || targets.find((target) => !target.sharp && inside(target, margin, margin)) || null;
    }
    let best = null;
    for (const target of targets) {
      const distance = Math.hypot((point.x - target.point.x) / target.radius, (point.y - target.point.y) / target.height);
      if (distance <= reach && (!best || distance < best.distance)) best = { ...target, distance };
    }
    return best;
  }

  // Lights up part `id` and lets it fade.
  function ring(id, velocity) {
    const { values } = getModel(currentMode);
    values.uEnergy.value[id] = Math.min(1.2, 0.55 + velocity * 0.5);
  }

  function playKey(index, velocity = 1) {
    ring(index + 1, velocity);
    tapped.set(index, performance.now() + 170);
  }
  const releaseKeys = () => tapped.clear();
  const holdKeys = (indexes) => { held = indexes; };
  const pluckString = (index, velocity = 1) => ring(index + 1, velocity);
  function hitDrum(id, velocity = 1) {
    const { data, values, stagecraft } = getModel(currentMode);
    const part = (data.ids?.indexOf(id) ?? -1) + 1;
    if (!part) return;
    ring(part, velocity);
    values.uPress.value[part] = Math.min(1.3, velocity * 1.2);
    stagecraft.pulse(velocity);
  }

  function setFretting(contacts = []) {
    const { data, stagecraft } = getModel(currentMode);
    if (data.stringXs) stagecraft.setFretting(contacts.map(({ stringIndex, t, bend = 0 }) => [data.stringXs[stringIndex] + bend * 0.06, data.topY + (data.bottomY - data.topY) * t, 0.26]));
  }

  // The sound being played right now, drawn on the synth's screen. samples: -1 to 1.
  const setWave = (samples) => models[currentMode]?.stagecraft.setWave(samples);

  function setLesson(gesture = "piano", mode = "piano") {
    setInstrument(mode, { assemble: false });
    teachingGesture = gesture;
    // Entry lessons show the pose beside the instrument it opens, play lessons put hands on the instrument,
    // and every other lesson is about the hands alone.
    const entering = gesture.endsWith("-entry");
    const playing = gesture.endsWith("-play") && gesture !== "air-play";
    const neck = isNeck();
    const { group } = getModel(currentMode);
    group.visible = entering || playing;
    group.position.set(entering ? 0.95 : neck ? 0.42 : 0, entering ? -0.35 : neck ? -0.3 : 0.1, 0);
    // The neck points to the upper left, as it does when the player holds the instrument.
    group.rotation.set(0, 0, !neck ? 0 : entering ? -0.35 : 0.95);
    group.scale.setScalar(entering ? (neck ? 0.42 : 0.38) : neck ? 0.8 : 0.7);
    // What each guide hand does. The names are explained in handPose below.
    const acts = {
      "guitar-play": ["fret", "strum"], "metal-play": ["fret", "strum"], "bass-play": ["fret", "strum"],
      "synth-play": ["pinch"], "piano-play": ["tap", "tap"], "drums-play": ["hit", "hit"],
      "dholak-play": ["tap", "tap"], "tabla-play": ["tap", "tap"], "sitar-play": ["fret", "tap"], "harmonium-play": ["tap", "tap"],
      lock: ["thumb", "thumb"], "air-return": ["open", "open"], create: ["held pinch", "held pinch"],
      "air-play": ["point"], move: ["open", "held pinch"], trash: ["pinch"], clear: ["open", "open"], complete: ["open", "open"],
    };
    const entries = { guitar: "point", synth: "two", metal: "three", piano: "four", bass: "thumb", drums: "fist" };
    handActs = acts[gesture] || [entries[gesture.replace("-entry", "")] || "open"];
    guideHands.forEach((hand) => {
      scene.remove(hand.group);
      hand.dispose();
    });
    const alone = handActs.length === 1;
    guideHands = handActs.map((_, index) => {
      const hand = createHand(index === 1);
      hand.home = playing && neck ? (index ? { x: 0.86, y: -1.0 } : { x: -0.95, y: 0.28 })
        : { x: index ? 0.98 : entering ? -0.95 : alone ? 0 : -0.98, y: playing ? -1.35 : alone ? -0.45 : -0.3 };
      hand.group.position.set(hand.home.x, hand.home.y, 0.8);
      hand.group.scale.setScalar(playing ? 1.15 : entering ? 1.45 : alone ? 2.1 : 1.45);
      scene.add(hand.group);
      return hand;
    });
  }

  // The fingers move too: a pinch closes and opens, a finger taps, a strumming hand stays loose.
  function handPose(act, time, index) {
    const wave = (speed, shift = 0) => (Math.sin(time * speed + shift) + 1) / 2;
    const firm = (value) => clamp(value * 1.8 - 0.4, 0, 1);
    if (act === "pinch") return blend(poses.reach, poses.pinch, firm(wave(0.0026)));
    if (act === "held pinch") return poses.pinch;
    if (act === "fret") return blend(poses.fret, poses.reach, wave(0.0011) * 0.25);
    if (act === "strum") return blend(poses.loose, poses.reach, wave(0.004) * 0.5);
    if (act === "hit") return blend(poses.reach, poses.loose, wave(0.004, index * 1.3));
    if (act === "tap") {
      const pose = structuredClone(poses.reach);
      pose.fingers[0][0] += firm(wave(0.004, index * 2.2)) * 0.6;
      return pose;
    }
    return blend(poses[act], poses.loose, wave(0.0014, index) * (act === "open" ? 0.14 : 0.03));
  }

  // How the guide hands move in each lesson.
  function animateLesson(time) {
    const [left, right] = guideHands.map(({ group }) => group);
    guideHands.forEach(({ group, home, values, setPose: bend }, index) => {
      bend(handPose(handActs[index], time, index));
      group.position.set(home.x, home.y + Math.sin(time * 0.0018 + index * 1.8) * 0.025, 0.8);
      group.rotation.set(0, Math.sin(time * 0.0009 + index) * 0.16, Math.sin(time * 0.0013 + index) * 0.018);
      values.uTime.value = time;
    });
    const beat = (speed, shift = 0) => Math.max(0, Math.sin(time * speed + shift));
    if (teachingGesture === "create") {
      const gap = 0.42 + (Math.sin(time * 0.00115) + 1) / 2 * 0.62;
      left.position.x = -gap;
      right.position.x = gap;
    } else if (teachingGesture === "clear") {
      const clap = beat(0.0025) ** 3 * 0.3;
      left.position.x = -0.98 + clap;
      right.position.x = 0.98 - clap;
      left.rotation.z = 0.18;
      right.rotation.z = -0.18;
    } else if (teachingGesture === "synth-play") {
      left.position.x = Math.sin(time * 0.00145) * 0.52;
      left.rotation.z = Math.sin(time * 0.00145) * 0.12;
    } else if (["guitar-play", "metal-play", "bass-play", "sitar-play"].includes(teachingGesture)) {
      // Along the neck for a new chord, and straight across the strings for a strum.
      const slide = Math.sin(time * 0.0011) * 0.16;
      left.position.x -= slide * 0.81;
      left.position.y += slide * 0.58;
      const sweep = teachingGesture === "sitar-play" ? 0 : Math.sin(time * 0.004) * 0.24;
      right.position.x += sweep * 0.58;
      right.position.y += sweep * 0.81;
    } else if (["piano-play", "harmonium-play", "dholak-play", "tabla-play"].includes(teachingGesture)) {
      left.position.y += beat(0.003) * 0.075;
      right.position.y += beat(0.003, 1.6) * 0.075;
    } else if (teachingGesture === "drums-play") {
      left.position.y -= beat(0.004) * 0.12;
      right.position.y -= beat(0.004, 1.3) * 0.12;
    }
    const { group } = getModel(currentMode);
    group.rotation.x = Math.sin(time * 0.0008 + 1) * 0.022;
    group.rotation.y = Math.sin(time * 0.0005) * 0.045;
  }

  function follow(group, elapsed) {
    if (!targetPose) return;
    const { x, y, angle, scale, side, lean } = targetPose;
    // The first pose is taken as it is. After that the instrument glides, equally fast at any frame rate.
    const ease = (halfLife) => settled ? 1 - 2 ** (-elapsed / halfLife) : 1;
    settled = true;
    const size = group.scale.y + (scale - group.scale.y) * ease(90);
    group.position.x += (x - group.position.x) * ease(55);
    group.position.y += (y - group.position.y) * ease(55);
    group.rotation.z += (angle - group.rotation.z) * ease(70);
    group.rotation.y += (lean - group.rotation.y) * ease(120);
    group.scale.set(size * side, size, size);
  }

  function animateParts({ values, targets, data }, time, elapsed) {
    targets.fill(0);
    for (const index of held) targets[index + 1] = 1;
    for (const [index, until] of tapped) {
      if (time > until) tapped.delete(index);
      else targets[index + 1] = 1;
    }
    const [energy, press] = [values.uEnergy.value, values.uPress.value];
    const fade = 2 ** (-elapsed / (isNeck() ? 190 : 110));
    const move = 1 - 2 ** (-elapsed / 26);
    for (let id = 1; id < playableParts; id += 1) {
      energy[id] = Math.max(energy[id] * fade, targets[id] * 0.75);
      if (energy[id] < 0.004) energy[id] = 0;
      press[id] += (targets[id] - press[id]) * (data.ids ? move * 0.5 : move);
    }
  }

  function render(time) {
    const elapsed = clamp(time - frameAt, 0, 100);
    frameAt = time;
    const model = getModel(currentMode);
    const { group, values, stagecraft } = model;
    if (assembling) {
      assembleFrom ??= time;
      values.uBuild.value = clamp((time - assembleFrom) / (showcased ? assemblyTime * 1.5 : assemblyTime), 0, 1);
      assembling = values.uBuild.value < 1;
    }
    if (showcased) {
      const neck = isNeck();
      group.scale.setScalar(neck ? 1.12 : currentMode === "drums" ? 1.3 : 1.25);
      group.position.set(neck ? -0.75 : 0, (currentMode === "drums" ? 0.12 : neck ? -0.3 : -0.35) + Math.sin(time * 0.0009) * 0.05, 0);
      group.rotation.set(neck ? 0 : 0.1, Math.sin(time * 0.00045) * 0.42, neck ? -1.12 : 0);
    } else if (teaching) animateLesson(time);
    else follow(group, elapsed);
    animateParts(model, time, elapsed);
    values.uTime.value = time % 1e6;
    stagecraft.update(time, values.uBuild.value, elapsed);
    notes?.update(time, camera.position.z);
    projector.render(scene, camera, time % 1e6);
    empty = false;
  }

  // The player's own hands, drawn as light in front of the instrument. Seen from the front by the camera, shown as from the player's eyes.
  const ownHands = new Map();
  const simpleHands = () => detail >= 2;
  // Smaller movements than this cannot be seen, so the hand is not bent again for them.
  const still = 0.0015 ** 2;
  function setHands(hands, { x, y, width, height }) {
    for (const [id, own] of ownHands) if (!hands.some((hand) => hand.id === id)) own.group.visible = false;
    if (!hands.length) return;
    const rect = canvas.getBoundingClientRect();
    for (const { id, landmarks } of hands) {
      if (!landmarks) continue;
      if (!ownHands.has(id)) {
        const made = createHand(false, { light: true });
        made.onlyBones(simpleHands());
        scene.add(made.group);
        ownHands.set(id, { ...made, points: Array.from({ length: 21 }, () => new THREE.Vector3()) });
      }
      const own = ownHands.get(id);
      const fresh = !own.group.visible;
      own.group.visible = true;
      own.values.uTime.value = performance.now() % 1e6;
      const across = width / rect.height * visibleHeight;
      let moved = 0;
      landmarks.forEach((mark, index) => {
        const depth = 1.1 + (mark.z || 0) * across * 0.8;
        const nearer = 1 - depth / camera.position.z;
        const flat = screenToWorld({ x: x + (1 - mark.x) * width, y: y + mark.y * height }, rect);
        handSpot.set(flat.x * nearer, flat.y * nearer, depth);
        moved = Math.max(moved, handSpot.distanceToSquared(own.points[index]));
        if (fresh || moved > still) own.points[index].lerp(handSpot, fresh ? 1 : 0.6);
      });
      if (fresh || moved > still) own.track(own.points);
    }
  }
  const handSpot = new THREE.Vector3();

  // Sends up a music symbol from a point on the page.
  function raiseNote(point, velocity = 0.8, time = performance.now()) {
    const { x, y } = screenToWorld(point);
    notes?.raise(x, y, velocity, time, visibleHeight / 2);
  }
  const clearNotes = () => notes?.clear();

  // Air Strings has no instrument model: only the symbols are drawn, and nothing at all while there are none.
  function renderNotes(time) {
    const handsShown = [...ownHands.values()].some((own) => own.group.visible);
    if (!notes || (empty && !notes.busy() && !handsShown)) return;
    const { group } = getModel(currentMode);
    group.visible = false;
    notes.update(time, camera.position.z);
    projector.render(scene, camera, time % 1e6);
    group.visible = true;
    empty = !notes.busy() && !handsShown;
  }

  // Launch screen: one instrument turning slowly.
  function showcase(mode) {
    if (showcased && mode === currentMode) return;
    showcased = true;
    setInstrument(mode);
  }

  // For the color check: the hand without the instrument behind it.
  function showHandsOnly() { getModel(currentMode).group.visible = false; }

  function dispose() {
    sizeObserver.disconnect();
    projector.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  setInstrument("guitar", { assemble: false });
  resize();
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  return {
    render, setInstrument, setPose, getStringSegments, getKeyTargets, getDrumTargets, hitTest, playKey, holdKeys, releaseKeys, hitDrum, pluckString,
    setFretting, setWave, setLesson, showHandsOnly, showcase, setDetail, prepare, raiseNote, renderNotes, setHands, clearNotes, dispose, getInstrument: () => currentMode,
  };
}
