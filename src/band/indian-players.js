// How the four players on the floor use their hands. The body itself is made by figure.js, the beat and the look by player.js.
import * as THREE from "../../vendor/three/three.module.js";
import { fretAt } from "./gear.js";
import { buildDholak, buildHarmonium, buildSitar, buildTabla } from "./indian-gear.js";
import { reachKey, stickLift, strumPlace } from "./playing.js";

const { clamp } = THREE.MathUtils;
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const up = vector(0, 1, 0);
const hands = ["right", "left"];
// From the wrist to the fingertips of a flat hand.
const palmLong = 0.17;
// What still lies between that point and the finger that touches the skin, measured on these four bodies.
const reach = { tabla: { right: [-0.033, 0.029, 0.024], left: [-0.006, 0.042, 0.008] }, dholak: { right: [-0.028, 0.004, 0.031], left: [0.028, 0.004, 0.031] } };

// Two hands on skins. Every stroke belongs to one hand; it is lifted before the note and lands on it.
function drummer(voice, { cues, settle }) {
  const gear = voice === "tabla" ? buildTabla() : buildDholak();
  const handFor = (id) => (id === "ge" || id === "ke" ? "left" : "right");
  const limbs = { right: { last: -9999, pad: "na" }, left: { last: -9999, pad: "ge" } };
  function act(time, elapsed, pose) {
    for (const hand of hands) {
      const limb = limbs[hand];
      const next = cues.find(({ id }) => handFor(id) === hand) ?? null;
      const pad = gear.spot(limb.pad);
      if (next && next.id !== limb.pad) pad.lerp(gear.spot(next.id), THREE.MathUtils.smoothstep(time, Math.max(limb.last + 30, next.at - 200), next.at - 30));
      const lift = stickLift(time, limb.last, next?.at ?? null);
      const side = hand === "right" ? -1 : 1;
      // On the tabla a hand comes from behind and above, on the dholak from the side.
      const away = voice === "tabla" ? vector(side * 0.02, 1, -0.12) : vector(side, 0.1, -0.1);
      const back = (voice === "tabla" ? vector(side * 0.32, 0.36, -0.88) : vector(side * 0.22, 0.12, -0.95)).normalize();
      const tip = pad.add(vector(...reach[voice][hand])).addScaledVector(away, 0.008 + lift * (voice === "tabla" ? 0.085 : 0.1));
      const at = settle(hand, tip.clone().addScaledVector(back, palmLong).addScaledVector(away, -lift * 0.045), elapsed, 5);
      pose[hand] = {
        at, fingers: tip.clone().sub(at).normalize(), curl: 0.1, elbow: vector(side, -0.55, -0.35),
        palm: voice === "tabla" ? vector(side * -0.1, -1, 0) : vector(-side, -0.05, 0),
      };
      if (voice === "tabla") pose[hand].curls = limb.pad === "na" ? [0.05, 0.3, 0.5, 0.35] : limb.pad === "tin" ? [0.05, 0.2, 0.4, 0.3] : [0.12, 0.1, 0.14, 0.2];
    }
    pose.look = Math.sin(time * 0.00033 + (voice === "tabla" ? 0 : 2)) > 0.2 ? { down: 0.24, side: voice === "tabla" ? 0 : -0.1 } : { down: 0.02, side: voice === "tabla" ? 0.28 : -0.3 };
  }
  return { gear, act, note(id, velocity, at) { Object.assign(limbs[handFor(id)], { last: at, pad: id }); } };
}

// The right hand plays the keys and holds the last one, the left hand works the bellows behind them.
function harmonium({ cues, settle, memory }) {
  const gear = buildHarmonium();
  const right = { hand: null, x: 0, finger: 2, last: -9999, midi: null };
  function act(time, elapsed, pose, beats) {
    const next = cues[0];
    if (next && next.at - time < 260 && !next.planned) {
      next.planned = true;
      const { hand, finger } = reachKey(right.hand, next.id, true);
      Object.assign(right, { hand, finger, x: gear.keys.spot(next.id).x + (finger - 2) * 0.0235, last: next.at });
    }
    const held = right.midi !== null && time >= right.last && time - right.last < 2600;
    if (held) gear.keys.press(right.midi);
    const away = Math.abs(time - right.last);
    const press = held ? 1 : away < 150 ? 1 - away / 150 : 0;
    const deck = gear.keys.spot(60);
    const travel = clamp(Math.abs((memory.right?.x ?? right.x) - right.x) * 6, 0, 1);
    pose.right = { at: settle("right", vector(right.x - 0.015, deck.y + 0.078 + travel * 0.03 - press * 0.01, deck.z - 0.14), elapsed, 42), fingers: vector(0.12, -0.3, 1).normalize(), palm: vector(0, -1, -0.2).normalize(), curl: 0.3, press: { finger: right.finger, amount: press }, elbow: vector(-1, -0.4, -0.4) };
    const lid = gear.pump(0.5 + 0.5 * Math.sin(beats * Math.PI / 2));
    pose.left = { at: lid.clone().add(vector(0.05, 0.045, -0.12)), fingers: vector(-0.3, -0.12, 1).normalize(), palm: vector(-0.1, -1, -0.15).normalize(), curl: 0.5, elbow: vector(1, -0.3, -0.3) };
    pose.lean = 0.12;
    pose.look = Math.sin(time * 0.00029) > -0.2 ? { down: 0.26, side: 0 } : { down: 0, side: -0.35 };
  }
  return { gear, act, note(id, velocity, at) { right.midi = Number(id); right.last = at; } };
}

// The gourd rests beside the right foot, the neck goes up past the left shoulder.
function sitar({ cues, settle }) {
  const gear = buildSitar();
  const along = vector(0.7, 0.7, 0.12).normalize();
  const out = vector(-0.08, -0.04, 1).addScaledVector(along, 0).normalize();
  out.addScaledVector(along, -out.dot(along)).normalize();
  const across = along.clone().cross(out);
  const foot = vector(-0.24, 0.235, 0.26);
  gear.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, along, out));
  gear.group.position.copy(foot);
  const point = (x, y, z) => foot.clone().addScaledVector(across, x).addScaledVector(along, y).addScaledVector(out, z);
  const state = { last: -9999, down: true, midi: 62 };
  const fretFor = (midi) => clamp(Number(midi) - 58, 1, 18);
  function act(time, elapsed, pose) {
    const next = cues[0] ?? null;
    const strum = strumPlace(time, state.last, next && { at: next.at, down: !state.down }, state.down);
    pose.right = {
      at: settle("right", point(-0.075 - strum * 0.014, 0.05, 0.075), elapsed, 9), elbow: vector(-1, -0.1, 0.1),
      fingers: along.clone().multiplyScalar(0.55).addScaledVector(across, 0.8).addScaledVector(out, -0.22).normalize(), palm: out.clone().multiplyScalar(-1).addScaledVector(across, 0.15).normalize(), curls: [0.32 + strum * 0.1, 0.62, 0.75, 0.8], curl: 0.5,
    };
    if (next && next.at - time < 190) state.midi = next.id;
    const fret = fretFor(state.midi);
    const neck = (fretAt(gear.scale, fret) + fretAt(gear.scale, fret - 1)) / 2;
    // A long note is pulled a little across the fret and trembles.
    const since = time - state.last;
    const pull = since > 160 && since < 1500 ? Math.sin(since * 0.02) * 0.004 * clamp((since - 160) / 300, 0, 1) : 0;
    pose.left = {
      at: settle("left", point(0.082 + pull, neck - 0.03, -0.045), elapsed, 42), elbow: vector(0.8, -1, 0),
      fingers: across.clone().multiplyScalar(-0.6).addScaledVector(out, 0.76).addScaledVector(along, 0.12).normalize(), palm: out.clone().multiplyScalar(0.5).addScaledVector(across, -0.85).normalize(), curls: [0.62, 0.66, 0.85, 0.95], curl: 0.6,
    };
    pose.look = Math.sin(time * 0.00031 + 1) > -0.1 ? { down: 0.22, side: 0.3 } : { down: 0.05, side: 0.12 };
  }
  return { gear, act, note(id, velocity, at) { state.down = at - state.last > 900 ? true : !state.down; Object.assign(state, { last: at, midi: id }); } };
}

export const takeSeat = (tools) => (tools.voice === "sitar" ? sitar(tools) : tools.voice === "harmonium" ? harmonium(tools) : drummer(tools.voice, tools));
