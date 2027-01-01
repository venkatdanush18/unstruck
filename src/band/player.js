// One musician with a real instrument: decides where the hands, feet, back and head go. The body itself is made by figure.js.
import * as THREE from "../../vendor/three/three.module.js";
import { buildInstrument, buildStick, buildStrap, fretAt } from "./gear.js";
import { reachKey, stickLift, strumPlace } from "./playing.js";

const { clamp } = THREE.MathUtils;
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const up = vector(0, 1, 0);
const hands = ["right", "left"];
const toward = (elapsed, half) => 1 - 2 ** (-elapsed / half);
// The fret of the lowest note of each chord of the key, so the hand goes to other places for other chords.
const chordFrets = [5, 7, 3, 5, 7, 1, 3];

// seat: how a player on the floor sits and plays (indian-players.js). Everybody else is worked out here.
export function createPlayer(member, figure, glow, seat = null) {
  const { voice, hold } = member;
  const group = new THREE.Group();
  group.add(figure.group);
  const cues = [];
  const memory = { right: null, left: null };
  const state = { hit: 0, last: -9999, down: true, chord: 2, lookAt: 0 };
  const settle = (hand, goal, elapsed, half) => (memory[hand] ??= goal.clone()).lerp(goal, toward(elapsed, half)).clone();
  const own = seat?.({ voice, cues, settle, memory }) ?? null;
  const gear = own ? own.gear : buildInstrument(voice, glow);
  let act;

  if (gear) group.add(gear.group);
  if (own) {
    act = own.act;
    state.note = own.note;
  } else if (voice === "drums") {
    const sticks = hands.map(() => { const stick = buildStick(); group.add(stick); return stick; });
    const limbs = { right: { last: -9999, pad: "hat", from: "hat" }, left: { last: -9999, pad: "snare", from: "snare" }, foot: { last: -9999 } };
    const handFor = (id) => (id === "snare" || id === "tom" ? "left" : "right");
    const nextOf = (test) => cues.find(({ id }) => test(id)) ?? null;
    act = (time, elapsed, pose) => {
      hands.forEach((hand, index) => {
        const limb = limbs[hand];
        const next = nextOf((id) => id !== "kick" && handFor(id) === hand);
        const pad = gear.spot(limb.pad);
        // On the way to another drum the hand travels, it does not jump.
        if (next && next.id !== limb.pad) pad.lerp(gear.spot(next.id), THREE.MathUtils.smoothstep(time, Math.max(limb.last + 40, next.at - 260), next.at - 40));
        const lift = stickLift(time, limb.last, next?.at ?? null);
        const side = hand === "right" ? -1 : 1;
        const shoulder = vector(side * 0.2, 1.12, 0);
        const reach = pad.clone().sub(shoulder).setY(0).normalize();
        const tip = pad.clone().addScaledVector(up, 0.006 + lift * 0.3).addScaledVector(reach, -lift * 0.07);
        // The wrist leads, the tip follows it.
        const wrist = settle(hand, pad.clone().addScaledVector(reach, -0.33).add(vector(side * 0.03, 0.085 + lift * 0.13, 0)), elapsed, 14);
        const along = tip.clone().sub(wrist).normalize();
        pose[hand] = { at: wrist, fingers: along.clone().addScaledVector(up, -0.25).normalize(), palm: vector(side * -0.35, -1, 0).normalize(), curl: 0.82 };
        const stick = sticks[index];
        const grip = wrist.clone().addScaledVector(pose[hand].fingers, 0.075).addScaledVector(pose[hand].palm, 0.028);
        const line = tip.clone().sub(grip).normalize();
        stick.position.copy(tip).addScaledVector(line, -0.408);
        stick.quaternion.setFromUnitVectors(up, line);
      });
      const kick = nextOf((id) => id === "kick");
      pose.tap = 1 - stickLift(time, limbs.foot.last, kick?.at ?? null);
    };
    state.note = (id, velocity, at) => {
      gear.hit(id, velocity);
      if (id === "kick") limbs.foot.last = at;
      else Object.assign(limbs[handFor(id)], { last: at, pad: id });
    };
  } else if (gear?.keys) {
    const place = { right: { hand: null, x: -0.12, finger: 2, last: -9999, midi: 64 }, left: { hand: null, x: 0.3, finger: 2, last: -9999, midi: 48 } };
    const reachFor = (midi) => {
      const side = place.right;
      const { hand, finger } = reachKey(side.hand, midi, true);
      side.hand = hand;
      return { finger, x: gear.keys.spot(midi).x + (finger - 2) * 0.0235 };
    };
    act = (time, elapsed, pose) => {
      const right = place.right;
      const next = cues[0];
      if (next && next.at - time < 240 && next.planned !== true) { next.planned = true; Object.assign(right, reachFor(next.id), { midi: next.id, last: next.at }); }
      const deck = gear.keys.spot(60);
      for (const hand of hands) {
        const side = place[hand];
        const away = Math.abs(time - side.last);
        const press = side.last > 0 && away < 190 ? (1 - away / 190) ** 0.7 : 0;
        // Between notes that lie far apart the hand lifts a little.
        const travel = clamp(Math.abs((memory[hand]?.x ?? side.x) - side.x) * 6, 0, 1);
        const goal = vector(side.x, deck.y + 0.082 + travel * 0.03 - press * 0.012, deck.z - 0.145 + (hand === "left" ? 0.01 : 0));
        pose[hand] = { at: settle(hand, goal, elapsed, 46), fingers: vector(hand === "right" ? 0.1 : -0.1, -0.3, 1).normalize(), palm: vector(0, -1, -0.2).normalize(), curl: 0.3, press: { finger: side.finger, amount: press } };
      }
      pose.look = Math.sin(time * 0.00027 + member.seat) > -0.3 ? { down: 0.34, side: -0.08 } : { down: 0, side: -0.35 };
    };
    state.note = (id) => gear.keys.press(Number(id));
  } else if (gear) {
    // The instrument hangs on a strap against the stomach, neck up to the left.
    const { group: body, scale } = gear;
    const lean = new THREE.Euler(-0.14, 0.12, -1.13);
    const hang = vector(...hold.at);
    body.rotation.copy(lean);
    body.position.copy(hang);
    const point = (x, y, z) => vector(x, y, z).applyEuler(lean).add(body.position);
    const along = vector(0, 1, 0).applyEuler(lean);
    const out = vector(0, 0, 1).applyEuler(lean);
    const across = vector(1, 0, 0).applyEuler(lean);
    const low = point(...hold.pins[0]);
    const high = point(...hold.pins[1]);
    body.updateMatrix();
    const shoulder = figure.rest.LeftArm.y + 0.01;
    const strap = buildStrap([low, vector(-0.17, shoulder - 0.38, -0.12), vector(-0.02, shoulder - 0.12, -0.15), vector(0.095, shoulder + 0.045, -0.03), vector(0.12, shoulder - 0.05, 0.1), high]);
    group.add(strap);
    const bass = voice === "bass";
    act = (time, elapsed, pose) => {
      body.position.copy(hang).add(vector(pose.sway * 0.7, -pose.bob * 0.022, 0));
      strap.position.set(pose.sway * 0.6, -pose.bob * 0.02, 0);
      const next = cues[0] ?? null;
      const strum = strumPlace(time, state.last, next && { at: next.at, down: !state.down }, state.down);
      const width = bass ? 0.012 : 0.062;
      pose.right = {
        at: settle("right", point(-0.045 - (bass ? 0.02 : 0), bass ? 0.02 : 0.03, 0.082).addScaledVector(across, -strum * width - 0.035).addScaledVector(along, -0.055), elapsed, 9),
        fingers: along.clone().multiplyScalar(0.62).addScaledVector(across, 0.78).addScaledVector(out, -0.28).normalize(), palm: out.clone().multiplyScalar(-1).addScaledVector(across, 0.15).normalize(), curl: bass ? 0.42 : 0.62, pinch: !bass,
      };
      // The hand moves to the next chord just before it sounds.
      if (next && next.at - time < 150) state.chord = next.id;
      const fret = chordFrets[Number(state.chord) % 7] + (voice === "metal" ? 0 : 2);
      const neck = (fretAt(scale, fret) + fretAt(scale, fret - 1)) / 2;
      const shake = clamp((time - state.last) / 400, 0, 1) * Math.sin(time * 0.034) * (time - state.last < 1400 ? 0.0022 : 0);
      pose.left = {
        at: settle("left", point(0.052, neck - 0.03 + shake, -0.052), elapsed, 34),
        fingers: across.clone().multiplyScalar(-0.62).addScaledVector(out, 0.74).addScaledVector(along, 0.1).normalize(), palm: out.clone().multiplyScalar(0.5).addScaledVector(across, -0.85).normalize(), curl: 0.66 + (Number(state.chord) % 3) * 0.06,
      };
      if (Math.sin(time * 0.00031 + member.seat) > 0.1) pose.look = { down: 0.22, side: 0.42 };
    };
    state.note = (id, velocity, at) => { state.down = at - state.last > 900 ? true : !state.down; state.last = at; state.chord = Number(id); };
  } else {
    // Strings of light between two hands: the one instrument nobody can build.
    const lines = [0, 1, 2].map(() => {
      const line = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(120), 3)), new THREE.LineBasicMaterial({ color: glow.clone().multiplyScalar(2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      line.frustumCulled = false;
      group.add(line);
      return line;
    });
    act = (time, elapsed, pose, pulse) => {
      const slow = pulse * Math.PI / 4;
      const spread = 0.34 + Math.sin(slow) * 0.09;
      pose.right = { at: settle("right", vector(-spread, 1.17 + Math.sin(slow * 0.7) * 0.13, 0.4), elapsed, 90), fingers: vector(0.35, 0.55, 0.75).normalize(), palm: vector(1, 0.05, 0.1).normalize(), curl: 0.16 };
      pose.left = { at: settle("left", vector(spread, 1.2 + Math.cos(slow * 0.8) * 0.13, 0.4), elapsed, 90), fingers: vector(-0.35, 0.55, 0.75).normalize(), palm: vector(-1, 0.05, 0.1).normalize(), curl: 0.16 };
      lines.forEach((line, index) => {
        const { position } = line.geometry.attributes;
        const from = pose.right.at.clone().addScaledVector(pose.right.fingers, 0.06 + index * 0.05);
        const to = pose.left.at.clone().addScaledVector(pose.left.fingers, 0.06 + index * 0.05);
        for (let step = 0; step < position.count; step += 1) {
          const share = step / (position.count - 1);
          const wave = Math.sin(share * Math.PI) * Math.sin(time * 0.04 + share * 11 + index * 2) * (0.004 + state.hit * 0.03);
          position.setXYZ(step, from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share + wave, from.z + (to.z - from.z) * share);
        }
        position.needsUpdate = true;
      });
    };
    state.note = () => {};
  }

  const nature = { nod: 0.9 + (member.seat * 7 % 10) / 20, late: (member.seat * 13 % 7) * 0.012 };
  return {
    group, gear, own,
    cue(id, velocity, at) {
      cues.push({ id, velocity, at });
      cues.sort((a, b) => a.at - b.at);
      if (cues.length > 2000) cues.shift();
    },
    // Leaves the stage: notes that were still to come are forgotten.
    rest() { cues.length = 0; },
    fret(chord) { state.chord = Number(chord); },
    // Plays every note whose time has come and moves the body. Returns the notes that sounded.
    move(time, elapsed, pulse, calm) {
      const sounded = [];
      while (cues.length && cues[0].at <= time) {
        const { id, velocity, at } = cues.shift();
        // A note that is long gone, after a pause, is not played late.
        if (time - at < 400) { state.note(id, velocity, at); state.hit = Math.min(1, velocity); sounded.push(id); }
      }
      state.hit *= 2 ** (-elapsed / 150);
      const beats = calm ? 0 : pulse.beats(time) - nature.late;
      const phase = (beats % 1 + 1) % 1;
      const nod = Math.exp(-phase * 3.2) - Math.exp(-(1 - phase) * 6) * 0.35;
      const side = Math.sin(beats * Math.PI / 2 + member.seat);
      const pose = { bob: nod * 0.7, nod: nod * nature.nod, sway: side * (member.seated ? 0.012 : 0.028), turn: Math.sin(beats * Math.PI / 8 + member.seat) * 0.1, breath: Math.sin(time * 0.0016 + member.seat), tap: 0, look: null };
      act(time, elapsed, pose, beats);
      figure.pose(pose, elapsed);
      gear?.move?.(elapsed);
      return sounded;
    },
  };
}
