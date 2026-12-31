// What Learn draws over the hologram: light falling onto keys, rings closing on drums, the next chord on the neck, and a word after each note.
import { rgba, shown } from "./colors.js";
import { context } from "./dom.js";
import { chordZoneCount, chordZoneSpan } from "./harmony.js";
import { sitarZoneCount } from "./indian.js";
import { label } from "./hud.js";
import { learn, nameOf } from "./learn.js";
import { familyOf, lowestKey } from "./songs.js";
import { state } from "./state.js";
import { px, view } from "./view.js";

const between = (a, b, share) => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share });
// How many beats of the future are visible.
const ahead = 4;

// Wide soft strokes under a narrow bright one: light without canvas shadows, which are slow.
function glowStroke(path, width, strength = 1) {
  for (const [share, alpha] of [[3.4, 0.14], [2, 0.26], [1, 0.95]]) {
    context.lineWidth = width * share;
    context.strokeStyle = share === 1 ? rgba(shown.white, alpha * strength) : rgba(shown.glow, alpha * strength);
    context.stroke(path);
  }
}

function drawKeys(hologram, notes, beat, now) {
  const targets = hologram.getKeyTargets();
  if (!targets.length) return;
  const perBeat = px(74);
  const natural = targets.find((target) => !target.sharp);
  const landing = natural.top;
  // Seen in perspective, a key leans. Its middle and the distance to its neighbors are what the eye follows.
  const keyWidth = (targets.at(-1).point.x - targets[0].point.x) / (targets.length - 1) * 1.45;
  const expected = new Set(learn.run.expected.map((note) => note));
  for (const note of notes) {
    const target = targets[note.id - lowestKey];
    if (!target) continue;
    const width = keyWidth * (target.sharp ? 0.5 : 0.72);
    const bottom = Math.min(landing, landing - (note.beat - beat) * perBeat);
    const height = Math.max(px(20), (note.length - 0.14) * perBeat);
    // A note that has landed sinks into its key.
    const top = Math.min(bottom, landing - (note.beat + note.length - 0.14 - beat) * perBeat);
    const fade = Math.max(0, 1 - Math.max(0, note.beat - beat) / ahead);
    const beam = new Path2D();
    beam.roundRect(target.point.x - width / 2, Math.max(view.camera.y - height, Math.min(top, bottom - px(8))), width, Math.max(px(8), bottom - Math.min(top, bottom - px(8))), px(9));
    const light = context.createLinearGradient(0, bottom - height, 0, bottom);
    light.addColorStop(0, rgba(shown.glow, 0.12 + 0.3 * fade));
    light.addColorStop(1, rgba(shown.white, 0.4 + 0.58 * fade));
    context.fillStyle = light;
    context.fill(beam);
    glowStroke(beam, Math.max(1, px(1.6)), 0.35 + 0.65 * fade);
    if (!expected.has(note)) continue;
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.007);
    const key = new Path2D();
    const wide = target.sharp ? keyWidth * 0.62 : keyWidth * 0.98;
    key.roundRect(target.point.x - wide / 2, target.top, wide, target.bottom - target.top, px(6));
    context.fillStyle = rgba(shown.white, 0.5 + 0.42 * pulse);
    context.fill(key);
    glowStroke(key, px(2.4));
    label(nameOf(note.id), target.point.x, target.bottom + px(28), { size: 19, lit: true });
  }
}

function drawDrums(hologram, notes, beat) {
  const targets = new Map(hologram.getDrumTargets().map((target) => [target.id, target]));
  for (const note of notes) {
    const target = targets.get(note.id);
    const until = Math.max(0, note.beat - beat);
    if (!target || until > 2) continue;
    const next = learn.run.expected.includes(note);
    const ring = (size) => {
      const path = new Path2D();
      path.ellipse(target.point.x, target.point.y, target.radius * size, target.height * size, 0, 0, Math.PI * 2);
      return path;
    };
    const near = 1 - until / 2;
    if (next) {
      context.fillStyle = rgba(shown.white, 0.16 + 0.5 * near);
      context.fill(ring(1));
      glowStroke(ring(1), px(2.6));
    }
    if (until > 0.02) glowStroke(ring(1 + until * 0.75), px(2 + near * 2), 0.25 + 0.75 * near);
  }
}

function drawNeck(hologram, notes, beat, now) {
  const segments = hologram.getStringSegments();
  if (!segments.length) return;
  const [first, last] = [segments[0], segments.at(-1)];
  const [from, to] = chordZoneSpan;
  const share = (zone) => from + (to - from) * zone / (learn.voice === "sitar" ? sitarZoneCount : chordZoneCount);
  const zonePath = (zone, grow = 0) => {
    const path = new Path2D();
    const [a, b] = [share(zone) + 0.004, share(zone + 1) - 0.004];
    const corner = (line, other, at) => { const p = between(line.start, line.end, at); const q = between(other.start, other.end, at); return between(p, q, -0.12 - grow); };
    [corner(first, last, a), corner(first, last, b), corner(last, first, b), corner(last, first, a)].forEach(({ x, y }, index) => path[index ? "lineTo" : "moveTo"](x, y));
    path.closePath();
    return path;
  };
  const [note] = learn.run.expected;
  if (!note) return;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.007);
  const ready = state.anyTap || learn.zone === note.id;
  context.fillStyle = rgba(shown.white, ready ? 0.86 : 0.3 + 0.4 * pulse);
  context.fill(zonePath(note.id));
  glowStroke(zonePath(note.id), px(3));
  const coming = notes.find((other) => other.beat > note.beat && other.id !== note.id);
  if (coming) glowStroke(zonePath(coming.id), px(1.4), 0.4);

  // Where and when to strum: a ring that closes on the strings.
  const spot = between(between(first.start, first.end, 0.82), between(last.start, last.end, 0.82), 0.5);
  const until = Math.max(0, note.beat - beat);
  const ring = (radius) => { const path = new Path2D(); path.arc(spot.x, spot.y, radius, 0, Math.PI * 2); return path; };
  glowStroke(ring(px(30)), px(3), ready || learn.run.mode === "time" ? 1 : 0.4);
  if (until > 0.02 && until < 2) glowStroke(ring(px(30) + until * px(56)), px(2.4), 1 - until / 2.4);
}

const tones = { good: 1, early: 0.85, late: 0.85, wrong: 0.8, missed: 0.55 };
function drawCheers(now) {
  const { x, y, width, height } = view.camera;
  for (const { text, verdict, at, point } of learn.cheers) {
    const age = (now - at) / 900;
    if (age < 0 || age > 1) continue;
    const spot = point ?? { x: x + width / 2, y: y + height * 0.3 };
    context.globalAlpha = Math.min(1, (1 - age) * 2.4) * tones[verdict];
    label(text, spot.x, Math.max(y + px(80), spot.y - px(70) - px(46) * (1 - (1 - age) ** 3)), { size: verdict === "good" ? 18 : 16, lit: verdict === "good" });
  }
  context.globalAlpha = 1;
}

export function drawLearn(hologram, now, zone) {
  const { run, shownBeat } = learn;
  if (!run || hologram.getInstrument() !== learn.voice) return;
  learn.zone = zone;
  const { x, y, width, height } = view.camera;
  const notes = run.notes.filter((note) => !note.verdict && note.beat < shownBeat + ahead);
  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  context.lineJoin = "round";
  const family = familyOf(learn.voice);
  if (family === "keys") drawKeys(hologram, notes, shownBeat, now);
  else if (family === "drums") drawDrums(hologram, notes, shownBeat);
  else drawNeck(hologram, notes, shownBeat, now);
  drawCheers(now);
  context.restore();
}
