// Labels drawn over the hologram: where each chord, note and drum is, where the hands are, and where a hit landed.
import { context } from "./dom.js";
import { rgba, shown } from "./colors.js";
import { chordsInKey, chordZoneSpan, inScale, snapKey } from "./harmony.js";
import { handDrums, sitarNotes, swara } from "./indian.js";
import { drawMisses } from "./misses.js";
import { easyNotes, strikes } from "./play.js";
import { pitchNames, scaleModes, state } from "./state.js";
import { palette } from "../theme.js";
import { labelFont, px, view } from "./view.js";

const neckVoices = new Set(["guitar", "metal", "bass", "sitar"]);
const drumNames = { ge: "GE", ke: "KE", na: "NA", tin: "TIN", te: "TE", kick: "KICK", snare: "SNARE", tom: "TOM", floor: "FLOOR", cymbal: "CRASH", hat: "HI-HAT" };
const keyVoices = new Set(["piano", "synth", "harmonium"]);
const isDrum = (voice) => voice === "drums" || voice in handDrums;
const lowestKey = 48;

// Text sizes follow the camera picture and never fall below what can be read from a few steps away.
const textSize = (size) => Math.max(size * 0.8, px(size * 1.25));

export function label(text, x, y, { size = 13, lit = false, soft = false } = {}) {
  const height = textSize(size);
  context.font = `600 ${height}px ${labelFont}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const width = context.measureText(text).width + height * 0.9;
  if (!soft) {
    context.beginPath();
    context.roundRect(x - width / 2, y - height * 0.8, width, height * 1.6, height * 0.6);
    context.fillStyle = lit ? palette.white : "rgba(12,12,14,.68)";
    context.fill();
    context.lineWidth = Math.max(1, px(1.2));
    context.strokeStyle = lit ? palette.white : "rgba(255,255,255,.3)";
    context.stroke();
  }
  context.fillStyle = lit && !soft ? "#111113" : palette.white;
  context.fillText(text, x, y + height * 0.05);
}

const between = (a, b, share) => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share });

function drawNeck(hologram, now) {
  const segments = hologram.getStringSegments();
  if (!segments.length) return;
  const [first, last] = [segments[0], segments.at(-1)];
  // Labels go on the upper side of the neck, away from the fretting hand's arm.
  const [upper, lower] = first.start.y < last.start.y ? [first, last] : [last, first];
  const length = Math.hypot(upper.end.x - upper.start.x, upper.end.y - upper.start.y) || 1;
  let across = { x: -(upper.end.y - upper.start.y) / length, y: (upper.end.x - upper.start.x) / length };
  if (across.y > 0) across = { x: -across.x, y: -across.y };
  const edge = (line, share, away) => {
    const point = between(line.start, line.end, share);
    return { x: point.x + across.x * away, y: point.y + across.y * away };
  };

  const sitar = hologram.getInstrument() === "sitar";
  if (state.assist || sitar) {
    const { notes } = scaleModes[state.activeScaleIndex];
    // The places on the neck: seven chords, or the notes of the sitar.
    const chords = sitar ? sitarNotes(notes, state.assist).map((midi) => ({ name: swara(midi, notes) })) : chordsInKey(notes);
    const count = chords.length;
    const [from, to] = chordZoneSpan;
    const zoneAt = (index) => from + (to - from) * index / count;
    const active = state.chordZone;
    if (active !== null) {
      const corners = [edge(upper, zoneAt(active), px(7)), edge(upper, zoneAt(active + 1), px(7)), edge(lower, zoneAt(active + 1), -px(7)), edge(lower, zoneAt(active), -px(7))];
      context.beginPath();
      corners.forEach(({ x, y }, index) => context[index ? "lineTo" : "moveTo"](x, y));
      context.closePath();
      if (!state.learning) {
        context.fillStyle = "rgba(255,255,255,.26)";
        context.fill();
      }
      context.lineWidth = Math.max(1.2, px(2));
      context.strokeStyle = palette.white;
      context.stroke();
    }
    context.lineWidth = Math.max(1, px(1.4));
    context.strokeStyle = "rgba(255,255,255,.7)";
    context.beginPath();
    for (let index = 0; index <= count; index += 1) {
      const [a, b] = [edge(upper, zoneAt(index), px(6)), edge(upper, zoneAt(index), px(18))];
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
    }
    context.stroke();
    chords.forEach((chord, index) => {
      const at = edge(upper, (zoneAt(index) + zoneAt(index + 1)) / 2, px(36));
      const name = sitar || hologram.getInstrument() === "guitar" ? chord.name : pitchNames[chord.root] + (hologram.getInstrument() === "metal" ? "5" : "");
      // In a song the lit name is the chord to play next, not the one under the hand.
      const wanted = state.learnTarget !== null;
      label(name, at.x, at.y, { size: wanted && index === state.learnTarget ? 19 : count > 10 ? 10 : 14, lit: index === (state.learnTarget ?? active) });
    });
    // Mark strings muted by the active Easy Play chord so players see why a string is quiet (×).
    if (state.chord) {
      const voicing = easyNotes(hologram.getInstrument(), state.chord);
      segments.forEach((segment, index) => {
        if (voicing[index] !== null) return;
        const x = segment.start.x;
        const y = segment.start.y;
        const r = Math.max(5, px(7));
        context.beginPath();
        context.moveTo(x - r, y - r);
        context.lineTo(x + r, y + r);
        context.moveTo(x + r, y - r);
        context.lineTo(x - r, y + r);
        context.lineWidth = Math.max(1.4, px(2));
        context.strokeStyle = "rgba(255,255,255,.78)";
        context.stroke();
      });
    }
  }

  // Until the player has strummed, show where.
  if (!state.learning && now - Math.max(...state.guitarStringLastPluckedAt) > 5000) {
    const at = edge(lower, 0.82, -px(58));
    label(hologram.getInstrument() === "bass" || hologram.getInstrument() === "sitar" ? "PLUCK HERE" : "STRUM HERE", at.x, at.y, { size: 13 });
  }
}

function drawKeys(hologram) {
  const { notes } = scaleModes[state.activeScaleIndex];
  const held = new Set([...state.heldKeys.values()].map(({ index }) => index));
  const targets = hologram.getKeyTargets();
  const naturalWidth = targets.length > 2 ? targets[2].point.x - targets[0].point.x : 0;
  targets.forEach((target) => {
    const midi = lowestKey + target.index;
    if (!inScale(midi, notes)) return;
    const name = hologram.getInstrument() === "harmonium" ? swara(midi, notes) : pitchNames[midi % 12];
    const size = Math.min(textSize(12), naturalWidth * (name.length > 1 ? 0.5 : 0.62));
    context.font = `600 ${size}px ${labelFont}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    if (target.sharp) {
      context.beginPath();
      context.arc(target.point.x, target.bottom - size * 0.6, size * 0.2, 0, Math.PI * 2);
      context.fillStyle = palette.white;
      context.fill();
      return;
    }
    const y = target.bottom - size * 0.95;
    if (held.has(target.index)) {
      context.beginPath();
      context.arc(target.point.x, y, size * 0.78, 0, Math.PI * 2);
      context.fillStyle = palette.white;
      context.fill();
    }
    context.fillStyle = "#111113";
    context.fillText(name, target.point.x, y);
  });
}

let drawn = { hands: [], lights: [] };
// The drum each hand or fingertip would hit if it came straight down is lit, so the player can aim before striking.
function aimedDrums(targets) {
  const aimed = new Set();
  for (const hand of drawn.hands) {
    const strikers = hand.closedFist ? [hand.palm] : hand.fingertips;
    for (const tip of strikers) {
      const below = targets.filter(({ point, radius, height }) => Math.abs(point.x - tip.x) < radius && point.y + height > tip.y);
      if (below.length) aimed.add(below.reduce((a, b) => b.point.y < a.point.y ? b : a).id);
    }
  }
  return aimed;
}

// The drum itself fills with light as the finger comes down.
function lightDrum({ point, radius, height }, near) {
  context.beginPath();
  context.ellipse(point.x, point.y, radius * 0.94, height * 0.94, 0, 0, Math.PI * 2);
  context.fillStyle = rgba(shown.glow, 0.34 * near);
  context.fill();
  context.lineWidth = px(1.4 + near * 2.6);
  context.strokeStyle = rgba(shown.white, near);
  context.stroke();
}

// So does the string.
function lightStrings(hologram) {
  const segments = drawn.lights.some(({ near, string }) => string !== undefined && near > 0.12) ? hologram.getStringSegments() : [];
  for (const { string, near } of drawn.lights) {
    const line = segments[string];
    if (!line || near <= 0.12) continue;
    context.beginPath();
    context.moveTo(line.start.x, line.start.y);
    context.lineTo(line.end.x, line.end.y);
    context.lineWidth = px(3 + near * 6);
    context.strokeStyle = rgba(shown.glow, 0.45 * near);
    context.stroke();
    context.lineWidth = px(1 + near * 2);
    context.strokeStyle = rgba(shown.white, near);
    context.stroke();
  }
}

function drawDrums(hologram) {
  const targets = hologram.getDrumTargets();
  // With finger playing, a finger that starts to move lights its own drum.
  const aimed = state.fingers ? new Set(state.fingerLights.filter(({ near }) => near > 0.35).map(({ id }) => id)) : aimedDrums(targets);
  for (const target of targets) {
    const near = state.fingers ? Math.max(0, ...state.fingerLights.filter(({ id }) => id === target.id).map((light) => light.near)) : aimed.has(target.id) ? 0.6 : 0;
    if (near > 0.2) lightDrum(target, near);
  }
  for (const { id, point, height } of targets) label(drumNames[id], point.x, point.y + height * (id === "kick" ? 0.62 : 0.55), { size: 12, lit: aimed.has(id) });
}

// A ring on every fingertip that can play (all 5 per hand): solid once it holds a note.
function drawHands(voice) {
  for (const hand of drawn.hands) {
    const neck = neckVoices.has(voice);
    const points = keyVoices.has(voice)
      ? hand.fingertips
      : isDrum(voice)
        ? (hand.closedFist ? [hand.palm] : hand.fingertips)
        : neck && hand.id === "left"
          ? (state.assist ? [hand.palm] : hand.fingertips)
          : hand.fingertips;
    points.forEach(({ x, y }, fingerIndex) => {
      const pressed = (voice === "synth" || voice === "harmonium") && (hand.pinched || state.heldKeys.has(`${hand.id}-f${fingerIndex}`));
      context.beginPath();
      context.arc(x, y, px(pressed ? 9 : 11), 0, Math.PI * 2);
      context.fillStyle = pressed ? palette.white : "rgba(255,255,255,.2)";
      context.fill();
      context.lineWidth = Math.max(1.3, px(2.1));
      context.strokeStyle = palette.white;
      context.stroke();
    });
  }
}

// Shows what every finger is about to play, before it plays: a thread of light to its string, drum or key.
// The thread and the ring fill up as the finger comes closer, and the ring is full at the moment of the note.
function drawTouch(light, { thread = 0.2, name = null } = {}) {
  const { from, to, near } = light;
  const start = between(from, to, Math.min(0.4, px(12) / Math.max(1, Math.hypot(to.x - from.x, to.y - from.y))));
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(to.x, to.y);
  context.lineWidth = px(1.2 + near * 2.6);
  context.strokeStyle = rgba(shown.white, thread + (1 - thread) * near);
  context.stroke();
  context.beginPath();
  context.arc(to.x, to.y, px(3.5 + near * 4), 0, Math.PI * 2);
  context.fillStyle = rgba(shown.white, 0.45 + 0.55 * near);
  context.fill();
  context.beginPath();
  context.arc(from.x, from.y, px(15), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * near);
  context.lineWidth = px(3.4);
  context.strokeStyle = palette.white;
  context.stroke();
  if (name) label(name, from.x, from.y - px(light.level ? 56 : 32), { size: 11, lit: near > 0.7 });
}

function touchKeys(hologram) {
  const targets = hologram.getKeyTargets();
  const natural = targets.find(({ sharp }) => !sharp);
  if (!natural) return;
  for (const hand of drawn.hands) {
    hand.fingertips.forEach((tip, finger) => {
      // Curled fingers cannot play, so they show nothing.
      if (finger && Math.hypot(tip.x - hand.palm.x, tip.y - hand.palm.y) < hand.palmSpan * 0.55) return;
      const y = Math.max(tip.y, natural.top + (natural.bottom - natural.top) * 0.62);
      if (tip.y > natural.bottom + px(30) || tip.y < natural.top - px(190)) return;
      const key = hologram.hitTest({ x: tip.x, y: tip.y > natural.top ? tip.y : y }, targets) ?? hologram.hitTest({ x: tip.x, y }, targets);
      if (!key) return;
      const index = state.assist ? snapKey(key.index, lowestKey, scaleModes[state.activeScaleIndex].notes, targets.length) : key.index;
      const target = targets[index];
      const near = Math.max(0, Math.min(1, 1 - (natural.top - tip.y) / px(170)));
      const wide = Math.abs(targets.at(-1).point.x - targets[0].point.x) / (targets.length - 1) * (target.sharp ? 0.9 : 1.55);
      context.beginPath();
      context.roundRect(target.point.x - wide / 2, target.top, wide, target.bottom - target.top, px(5));
      context.fillStyle = rgba(shown.glow, 0.16 + 0.3 * near);
      context.fill();
      context.lineWidth = px(1.2 + near * 1.6);
      context.strokeStyle = rgba(shown.white, 0.4 + 0.6 * near);
      context.stroke();
      if (tip.y < natural.top) drawTouch({ from: tip, to: { x: target.point.x, y: natural.top }, near }, { thread: 0.15 });
    });
  }
}

function drawFingers(hologram, voice) {
  if (keyVoices.has(voice)) return touchKeys(hologram);
  if (!state.fingers) return;
  if (!isDrum(voice)) lightStrings(hologram);
  for (const light of drawn.lights) {
    if (!light.to) continue;
    // Ten threads to the drums would be a net. A drum's thread shows once its finger moves.
    if (isDrum(voice) && light.near < 0.2) label(drumNames[light.id], light.from.x, light.from.y - px(light.level ? 54 : 30), { size: 10 });
    else drawTouch(light, { name: isDrum(voice) ? drumNames[light.id] : light.name });
  }
}

function drawStrikes(now) {
  for (const { x, y, at, velocity } of strikes) {
    const age = (now - at) / 380;
    if (age < 0 || age > 1) continue;
    context.beginPath();
    context.arc(x, y, px(14 + age * 62 * velocity), 0, Math.PI * 2);
    context.globalAlpha = (1 - age) ** 1.5;
    context.lineWidth = px(1.5 + 5 * (1 - age));
    context.strokeStyle = palette.white;
    context.stroke();
  }
  context.globalAlpha = 1;
}

// The camera sends about 30 pictures a second, the screen shows 60, and a picture is a little old when its hand is found.
// So rings and threads glide on in the direction of the finger until the next picture. Only the drawing: what sounds never guesses.
export function leadPoint(before, point, between, age, limit) {
  if (!before || between < 8 || between > 90 || age <= 0) return point;
  const share = Math.min(age, 50) / between * 0.7;
  const [dx, dy] = [(point.x - before.x) * share, (point.y - before.y) * share];
  const far = Math.hypot(dx, dy);
  // A trembling hand should not tremble more.
  if (far < limit * 0.06) return point;
  const keep = Math.min(1, limit / far);
  return { x: point.x + dx * keep, y: point.y + dy * keep };
}
function ledHands(now) {
  const moved = new Map();
  const lead = (hand, before, point) => {
    const led = leadPoint(before, point, hand.seenAt - hand.prevSeenAt, now - hand.seenAt, px(46));
    moved.set(point, led);
    return led;
  };
  const hands = state.trackedHands.map((hand) => ({
    ...hand, palm: lead(hand, hand.previousPalm, hand.palm),
    fingertips: hand.fingertips.map((tip, finger) => lead(hand, hand.previousFingertips?.[finger], tip)),
  }));
  return { hands, lights: state.fingerLights.map((light) => ({ ...light, from: moved.get(light.from) ?? light.from })) };
}

export function drawHud(hologram, now) {
  drawn = ledHands(now);
  const voice = hologram.getInstrument();
  const { x, y, width, height } = view.camera;
  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  if (neckVoices.has(voice)) drawNeck(hologram, now);
  else if (isDrum(voice)) drawDrums(hologram);
  else drawKeys(hologram);
  drawFingers(hologram, voice);
  drawHands(voice);
  drawStrikes(now);
  drawMisses(now);
  context.restore();
}
