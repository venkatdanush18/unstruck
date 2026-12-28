// Labels drawn over the hologram: where each chord, note and drum is, where the hands are, and where a hit landed.
import { context } from "./dom.js";
import { chordsInKey, chordZoneCount, chordZoneSpan, inScale } from "./harmony.js";
import { easyNotes, strikes } from "./play.js";
import { pitchNames, scaleModes, state } from "./state.js";
import { palette } from "../theme.js";
import { labelFont, px, view } from "./view.js";

const neckVoices = new Set(["guitar", "metal", "bass"]);
const drumNames = { kick: "KICK", snare: "SNARE", tom: "TOM", floor: "FLOOR", cymbal: "CRASH", hat: "HI-HAT" };
const lowestKey = 48;

// Text sizes follow the camera picture and never fall below what can be read from a few steps away.
const textSize = (size) => Math.max(size * 0.8, px(size * 1.25));

function label(text, x, y, { size = 13, lit = false, soft = false } = {}) {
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

  if (state.assist) {
    const chords = chordsInKey(scaleModes[state.activeScaleIndex].notes);
    const [from, to] = chordZoneSpan;
    const zoneAt = (index) => from + (to - from) * index / chordZoneCount;
    const active = state.chordZone;
    if (active !== null) {
      const corners = [edge(upper, zoneAt(active), px(7)), edge(upper, zoneAt(active + 1), px(7)), edge(lower, zoneAt(active + 1), -px(7)), edge(lower, zoneAt(active), -px(7))];
      context.beginPath();
      corners.forEach(({ x, y }, index) => context[index ? "lineTo" : "moveTo"](x, y));
      context.closePath();
      context.fillStyle = "rgba(255,255,255,.26)";
      context.fill();
      context.lineWidth = Math.max(1.2, px(2));
      context.strokeStyle = palette.white;
      context.stroke();
    }
    context.lineWidth = Math.max(1, px(1.4));
    context.strokeStyle = "rgba(255,255,255,.7)";
    context.beginPath();
    for (let index = 0; index <= chordZoneCount; index += 1) {
      const [a, b] = [edge(upper, zoneAt(index), px(6)), edge(upper, zoneAt(index), px(18))];
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
    }
    context.stroke();
    chords.forEach((chord, index) => {
      const at = edge(upper, (zoneAt(index) + zoneAt(index + 1)) / 2, px(36));
      const name = hologram.getInstrument() === "guitar" ? chord.name : pitchNames[chord.root] + (hologram.getInstrument() === "metal" ? "5" : "");
      label(name, at.x, at.y, { size: 14, lit: index === active });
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
  if (now - Math.max(...state.guitarStringLastPluckedAt) > 5000) {
    const at = edge(lower, 0.82, -px(58));
    label(hologram.getInstrument() === "bass" ? "PLUCK HERE" : "STRUM HERE", at.x, at.y, { size: 13 });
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
    const name = pitchNames[midi % 12];
    const size = Math.min(textSize(12), naturalWidth * 0.62);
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

// The drum each hand or fingertip would hit if it came straight down is lit, so the player can aim before striking.
function aimedDrums(targets) {
  const aimed = new Set();
  for (const hand of state.trackedHands) {
    const strikers = hand.closedFist ? [hand.palm] : hand.fingertips;
    for (const tip of strikers) {
      const below = targets.filter(({ point, radius, height }) => Math.abs(point.x - tip.x) < radius && point.y + height > tip.y);
      if (below.length) aimed.add(below.reduce((a, b) => b.point.y < a.point.y ? b : a).id);
    }
  }
  return aimed;
}

function drawDrums(hologram) {
  const targets = hologram.getDrumTargets();
  const aimed = aimedDrums(targets);
  for (const { id, point, height } of targets) label(drumNames[id], point.x, point.y + height * (id === "kick" ? 0.62 : 0.55), { size: 12, lit: aimed.has(id) });
}

// A ring on every fingertip that can play (all 5 per hand): solid once it holds a note.
function drawHands(voice) {
  for (const hand of state.trackedHands) {
    const neck = neckVoices.has(voice);
    const points = voice === "piano" || voice === "synth"
      ? hand.fingertips
      : voice === "drums"
        ? (hand.closedFist ? [hand.palm] : hand.fingertips)
        : neck && hand.id === "left"
          ? (state.assist ? [hand.palm] : hand.fingertips)
          : hand.fingertips;
    points.forEach(({ x, y }, fingerIndex) => {
      const pressed = voice === "synth" && (hand.pinched || state.heldKeys.has(`${hand.id}-f${fingerIndex}`));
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

export function drawHud(hologram, now) {
  const voice = hologram.getInstrument();
  const { x, y, width, height } = view.camera;
  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  if (neckVoices.has(voice)) drawNeck(hologram, now);
  else if (voice === "drums") drawDrums(hologram);
  else drawKeys(hologram);
  drawHands(voice);
  drawStrikes(now);
  context.restore();
}
