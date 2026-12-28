// Air Strings: creating, plucking, moving, deleting and drawing strings.
import { playNote } from "./audio.js";
import { centerMessage, clearStringsButton, context, trashTarget } from "./dom.js";
import { pointSegmentDistance, stringCrossing } from "./geometry.js";
import { getPitch } from "./music.js";
import { palette } from "../theme.js";
import { state, strings } from "./state.js";
import { showHint } from "./ui.js";
import { labelFont, cameraDiagonal, px, view } from "./view.js";

export function clearAllStringsByClap() {
  const hadStrings = strings.length > 0;
  strings.splice(0, strings.length);
  state.draft = null;
  cancelDrag();
  state.lastStringCreatedAt = -Infinity;
  state.pairCreateArmed = true;
  state.creationHintShown = false;
  airFingerLastPlayed.clear();
  updateStringCount();
  showHint(hadStrings ? "STRINGS CLEARED" : "NO STRINGS TO CLEAR", "⌁", 1900);
  return hadStrings;
}

export function makeString(start, end) {
  const length = Math.hypot(end.x - start.x, end.y - start.y) / cameraDiagonal();
  if (length < 0.055) return;
  const now = performance.now();
  if (now - state.lastStringCreatedAt < 1000) {
    showHint("LET GO WITH BOTH HANDS FIRST", "⌁", 1600);
    return;
  }
  strings.push({ id: state.nextStringId++, start: { ...start }, end: { ...end }, createdAt: now, noteCount: 5, sectionVoices: Array(5).fill(state.activeVoice), lastPlayedAt: 0 });
  state.lastStringCreatedAt = now;
  state.pairCreateArmed = false;
  state.creationHintShown = false;
  updateStringCount();
  showHint(`${getPitch(length).label}–${getPitch(length, 4).label} · FIVE NOTES`, "＋", 1800);
}

export function pinchStartDistance() {
  return view.camera.height * 0.18;
}

export function requiredPinchSpread(startGap) {
  const viewportTarget = cameraDiagonal() * 0.13;
  return Math.max(viewportTarget, startGap * 1.55, startGap + px(100));
}

export function finishStringDraft() {
  if (!state.draft) return false;
  const finishedDraft = state.draft;
  state.draft = null;
  if (finishedDraft.hasSpread) {
    makeString(finishedDraft.maxStart || finishedDraft.start, finishedDraft.maxEnd || finishedDraft.end);
    return true;
  }
  showHint("STRING NOT SET · START CLOSE, THEN STRETCH FARTHER", "↔", 1900);
  return false;
}

export function updateStringCount() {
  clearStringsButton.hidden = strings.length === 0 || state.activeMode !== "air-strings" || state.academyMode;
  if (state.musicActive && strings.length === 0) {
    centerMessage.classList.add("is-visible");
  } else {
    centerMessage.classList.remove("is-visible");
  }
}

export function nearestString(point) {
  let match = null;
  let smallestDistance = Infinity;
  for (const string of strings) {
    const result = pointSegmentDistance(point, string.start, string.end);
    if (result.distance < smallestDistance) {
      smallestDistance = result.distance;
      match = { string, ...result };
    }
  }
  return smallestDistance < px(54) ? match : null;
}

export function isOverTrash(point) {
  const box = trashTarget.getBoundingClientRect();
  const tolerance = px(60);
  return point.x >= box.left - tolerance && point.x <= box.right + tolerance
    && point.y >= box.top - tolerance && point.y <= box.bottom + tolerance;
}

export function moveHeldString(point) {
  if (!state.drag) return;
  const string = strings.find((item) => item.id === state.drag.id);
  if (!string) return;
  if (state.drag.part === "whole") {
    const dx = point.x - state.drag.previous.x;
    const dy = point.y - state.drag.previous.y;
    string.start.x += dx;
    string.start.y += dy;
    string.end.x += dx;
    string.end.y += dy;
  } else {
    string[state.drag.part] = { ...point };
  }
  state.drag.previous = { ...point };
  const targeted = isOverTrash(point);
  trashTarget.classList.toggle("is-targeted", targeted);
}

export function cancelDrag() {
  if (state.drag?.mode === "trash") {
    const string = strings.find((item) => item.id === state.drag.id);
    if (string) {
      string.start = { ...state.drag.original.start };
      string.end = { ...state.drag.original.end };
    }
  }
  state.drag = null;
  trashTarget.classList.remove("is-visible", "is-targeted");
}

export function deckTargetAt(point) {
  const element = document.elementFromPoint(point.x, point.y)?.closest("[data-action], [data-tune]");
  return element?.disabled ? null : element ?? null;
}

export function beginOneHandPinch(hand, now, moveMode) {
  const element = hand.deckPoint && deckTargetAt(hand.deckPoint);
  if (element) {
    element.click();
    element.classList.add("is-hovered");
    hand.uiTarget = element;
    return;
  }
  const hit = nearestString(hand.index);
  if (!hit) return;
  if (moveMode) {
    state.drag = { id: hit.string.id, handId: hand.id, mode: "move", previous: { ...hand.index }, original: { start: { ...hit.string.start }, end: { ...hit.string.end } } };
    trashTarget.classList.add("is-visible");
    showHint("STRING SELECTED · MOVE WITH YOUR PINCH", "↗", 1800);
    return;
  }
  hand.pendingGrab = { id: hit.string.id, startedAt: now, mode: "trash" };
  trashTarget.classList.add("is-visible");
  showHint("HOLD PINCH ONE SECOND · DRAG INTO BIN", "⌁", 0);
}

export function advancePendingGrab(hand, now) {
  const pending = hand.pendingGrab;
  if (!pending) return;
  const string = strings.find((item) => item.id === pending.id);
  if (!string || pointSegmentDistance(hand.index, string.start, string.end).distance > px(88)) {
    hand.pendingGrab = null;
    return;
  }
  if (now - pending.startedAt < 1000) return;
  state.drag = {
    id: pending.id,
    handId: hand.id,
    mode: pending.mode,
    previous: { ...hand.index },
    original: { start: { ...string.start }, end: { ...string.end } },
  };
  hand.pendingGrab = null;
  trashTarget.classList.add("is-visible");
  showHint(pending.mode === "move" ? "STRING SELECTED · MOVE WITH YOUR PINCH" : "STRING SELECTED · THROW IT IN THE BIN", "↗", 1800);
}

export function finishOneHandPinch(hand) {
  const hadPendingGrab = Boolean(hand.pendingGrab);
  hand.pendingGrab = null;
  if (hand.uiTarget) {
    hand.uiTarget.classList.remove("is-hovered");
    hand.uiTarget = null;
  }
  if (state.drag && state.drag.handId === hand.id) {
    const targeted = isOverTrash(hand.index);
    if (targeted) {
      const index = strings.findIndex((item) => item.id === state.drag.id);
      if (index >= 0) strings.splice(index, 1);
      updateStringCount();
      showHint("STRING CLEARED", "⌫", 1400);
    } else if (state.drag.mode === "trash") {
      const string = strings.find((item) => item.id === state.drag.id);
      if (string) {
        string.start = { ...state.drag.original.start };
        string.end = { ...state.drag.original.end };
      }
    }
    state.drag = null;
    trashTarget.classList.remove("is-visible", "is-targeted");
  }
  if (hadPendingGrab && !state.drag) trashTarget.classList.remove("is-visible", "is-targeted");
}

const airFingerLastPlayed = new Map();

export function maybePluck(hand, now) {
  if (hand.pinched) return;
  const tips = hand.fingertips?.length ? hand.fingertips : [hand.index];
  const prevTips = hand.previousFingertips?.length ? hand.previousFingertips : [hand.previousIndex];
  const elapsed = Math.max(16, now - (hand.prevSeenAt || hand.previousIndexAt || now));
  for (let fingerIndex = 0; fingerIndex < tips.length; fingerIndex += 1) {
    const tip = tips[fingerIndex];
    const previous = prevTips[fingerIndex];
    if (!tip || !previous) continue;
    const distanceMoved = Math.hypot(tip.x - previous.x, tip.y - previous.y);
    if (distanceMoved < px(2.2)) continue;
    const speed = distanceMoved * 1000 / elapsed;
    const velocity = Math.max(0.42, Math.min(1.35, 0.46 + speed / px(1650)));
    for (const string of strings) {
      const fingerKey = `${string.id}-${hand.id}-${fingerIndex}`;
      if (now - (airFingerLastPlayed.get(fingerKey) || -Infinity) < 140) continue;
      if (now - string.lastPlayedAt < 65) continue;
      const pointHit = pointSegmentDistance(tip, string.start, string.end);
      const previousDistance = pointSegmentDistance(previous, string.start, string.end).distance;
      const crossingT = stringCrossing(previous, tip, string.start, string.end);
      const approachedString = pointHit.distance < px(26) && previousDistance > pointHit.distance + px(0.7) && speed > px(120);
      if (crossingT !== null || approachedString) {
        const length = Math.hypot(string.end.x - string.start.x, string.end.y - string.start.y) / cameraDiagonal();
        const sectionPosition = crossingT === null ? pointHit.t : crossingT;
        const noteSection = Math.min(4, Math.floor(sectionPosition * 5));
        const voice = string.sectionVoices?.[noteSection] || string.voice || state.activeVoice;
        const hitX = string.start.x + (string.end.x - string.start.x) * sectionPosition;
        const pan = ((hitX - view.camera.x) / Math.max(1, view.camera.width) * 2 - 1) * 0.72;
        playNote(getPitch(length, noteSection).hz, voice, false, velocity, null, 0, { pan });
        state.instrumentHologram?.raiseNote(tip, velocity, now);
        airFingerLastPlayed.set(fingerKey, now);
        string.lastPlayedAt = now;
        string.pluckUntil = now + 360;
        string.pluckStartedAt = now;
        string.pluckSection = noteSection;
        string.pluckVelocity = velocity;
        break;
      }
    }
  }
}

// A string is a white core inside a blue glow, like the holograms. Sizes follow the camera picture so it reads at any resolution.
export function drawString(string, now, draftLine = false) {
  const unit = Math.max(0.75, px(1.25));
  const { start: fullStart, end: fullEnd } = string;
  const progress = draftLine || !string.createdAt ? 1 : Math.min(1, Math.max(0, (now - string.createdAt) / 420));
  const growth = 1 - (1 - progress) ** 3;
  const center = { x: (fullStart.x + fullEnd.x) / 2, y: (fullStart.y + fullEnd.y) / 2 };
  const grow = (point) => ({ x: center.x + (point.x - center.x) * growth, y: center.y + (point.y - center.y) * growth });
  const start = grow(fullStart);
  const end = grow(fullEnd);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const pixelLength = Math.hypot(dx, dy) || 1;
  const normal = { x: -dy / pixelLength, y: dx / pixelLength };
  const plucked = (string.pluckUntil || 0) > now;
  const strength = plucked ? Math.max(0.42, Math.min(1.35, string.pluckVelocity || 0.75)) : 0;
  const since = now - (string.pluckStartedAt || now);
  const amplitude = plucked ? (3 + strength * 6) * unit * Math.max(0, 1 - since / 360) : 0;

  const path = new Path2D();
  path.moveTo(start.x, start.y);
  if (amplitude) {
    for (let step = 1; step <= 48; step += 1) {
      const t = step / 48;
      const wave = Math.sin(t * Math.PI * 12 + since * 0.085) * Math.sin(t * Math.PI) * amplitude;
      path.lineTo(start.x + dx * t + normal.x * wave, start.y + dy * t + normal.y * wave);
    }
  } else path.lineTo(end.x, end.y);

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  if (draftLine) context.setLineDash([10 * unit, 9 * unit]);
  // Two wide translucent strokes make the glow. Canvas shadows look the same but are far slower.
  for (const [color, width] of [["rgba(30,107,255,.28)", 14 + strength * 8], ["rgba(30,107,255,.85)", 5.5 + strength * 2], [palette.white, 2 + strength]]) {
    context.strokeStyle = color;
    context.lineWidth = width * unit;
    context.stroke(path);
  }
  context.setLineDash([]);
  for (const endpoint of [start, end]) {
    context.beginPath();
    context.arc(endpoint.x, endpoint.y, 5 * unit, 0, Math.PI * 2);
    context.fillStyle = palette.white;
    context.fill();
    context.lineWidth = 2.5 * unit;
    context.strokeStyle = palette.blue;
    context.stroke();
  }
  if (!draftLine && progress === 1) {
    const length = pixelLength / cameraDiagonal();
    const fontSize = Math.max(11, 13 * unit);
    context.font = `600 ${fontSize}px ${labelFont}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (let section = 0; section < 5; section += 1) {
      const t = (section + 0.5) / 5;
      const label = getPitch(length, section).label;
      const active = plucked && string.pluckSection === section;
      const width = context.measureText(label).width + fontSize;
      const height = fontSize * 1.55;
      const x = start.x + dx * t + normal.x * height * 1.05;
      const y = start.y + dy * t + normal.y * height * 1.05;
      context.fillStyle = active ? palette.blue : "rgba(5,8,15,.8)";
      context.beginPath();
      context.roundRect(x - width / 2, y - height / 2, width, height, 5 * unit);
      context.fill();
      context.fillStyle = palette.white;
      context.fillText(label, x, y);
      if (section) {
        const tick = section / 5;
        context.beginPath();
        context.moveTo(start.x + dx * tick - normal.x * 7 * unit, start.y + dy * tick - normal.y * 7 * unit);
        context.lineTo(start.x + dx * tick + normal.x * 7 * unit, start.y + dy * tick + normal.y * 7 * unit);
        context.lineWidth = 2 * unit;
        context.strokeStyle = palette.glow;
        context.stroke();
      }
    }
  }
  context.restore();
}
