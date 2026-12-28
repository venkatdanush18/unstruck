// How hands play the six instruments. gestures.js decides whether an instrument may be played; this file decides what sounds.
import { bendString, chokeDrum, holdNote, playMutedTick, playNote, releaseAllNotes, releaseNote } from "./audio.js";
import { guitarFretCopy, guitarNoteCopy } from "./dom.js";
import { pointSegmentDistance, segmentCrossing } from "./geometry.js";
import {
  bassVoicing, chordsInKey, chordZoneAt, frequencyOf, guitarVoicing, leadVoicing, powerVoicing, snapKey, triadFrom,
} from "./harmony.js";
import { fretForPosition, guitarNoteName } from "./music.js";
import { academyLessons, guitarStringNames, guitarTuning, instrumentInstructions, instrumentModes, scaleModes, state, voiceMarks, voiceNames } from "./state.js";
import { hideHint, showHint } from "./ui.js";
import { px, view } from "./view.js";

const neckVoices = new Set(["guitar", "metal", "bass"]);
const bassTuning = [41.2034, 55, 73.416, 97.998];
const lowestKey = 48;
const scaleNotes = () => scaleModes[state.activeScaleIndex].notes;
const soloSound = () => ["lead", "solo"].includes(state.sounds[state.activeVoice]);

// Per-hand tracking memory: rest/rearm timers, stroke trails, active finger locks, and cooldowns.
const memory = new Map();
const fretLocks = new Map();
const rightFingerLast = new Map();
const drumCooldown = new Map();
const memoryOf = (hand) => {
  if (!memory.has(hand.id)) memory.set(hand.id, { resting: null, fingers: [null, null, null, null, null], playedAt: -Infinity });
  return memory.get(hand.id);
};

// Recent strikes, drawn by hud.js as rings where they happened.
export const strikes = [];
function strike(point, now, velocity) {
  strikes.push({ x: point.x, y: point.y, at: now, velocity });
  if (strikes.length > 24) strikes.shift();
  state.instrumentHologram?.raiseNote(point, velocity, now);
}

// Lets go of every held synth note. Called whenever hands stop playing: paused, another gesture, or a lost camera.
export function restHands() {
  if (!state.heldKeys.size) return;
  releaseAllNotes();
  state.heldKeys.clear();
  state.instrumentHologram?.holdKeys([]);
}

export function resetPlaying() {
  memory.clear();
  fretLocks.clear();
  rightFingerLast.clear();
  drumCooldown.clear();
  strikes.length = 0;
  state.instrumentHologram?.clearNotes();
  releaseAllNotes();
  Object.assign(state, { chord: null, chordZone: null, steadyBody: null, heldKeys: new Map() });
}

// Trackers tremble. A fast movement only counts as a stroke if it also went somewhere over the last two pictures.
// Returns every fingertip's speed toward the instrument, down or forward (palm-normalized), in page pixels per second.
function strokes(hand, own, now) {
  const trail = own.trail ??= [];
  const norm = Math.max(0.06, hand.palmSpanNorm || 0.16);
  const tips = hand.fingertips || [];
  const current = { tips, depths: hand.tipDepths || tips.map(() => 0), norm, at: hand.seenAt ?? now };
  if (trail.at(-1)?.at !== current.at) trail.push(current);
  while (trail.length > 3 || now - trail[0].at > 250) {
    if (trail.length < 2) break;
    trail.shift();
  }
  const over = (earlier, index) => {
    const elapsed = Math.max(16, current.at - earlier.at) / 1000;
    const towardNorm = ((earlier.depths[index] ?? 0) - (current.depths[index] ?? 0)) / current.norm;
    const depthSpeed = towardNorm / elapsed;
    return Math.max(((current.tips[index]?.y ?? 0) - (earlier.tips[index]?.y ?? 0)) / elapsed, depthSpeed > 3.2 ? depthSpeed * px(165) : 0);
  };
  return tips.map((_, index) => trail.length < 2 ? 0 : Math.min(over(trail.at(-2), index), over(trail[0], index) * 1.45));
}

// After a hit, a fingertip has to lift, or rest for a moment, before it can hit again.
function rearmed(rest, tip, speed, now) {
  rest.lowest = Math.max(rest.lowest, tip.y);
  return tip.y < rest.lowest - px(20) || (speed < px(80) && now - rest.at > 155);
}

const seconds = (hand, now) => Math.max(16, now - (hand.prevSeenAt ?? hand.previousIndexAt ?? now)) / 1000;
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const strikeVelocity = (speed) => Math.max(0.42, Math.min(1.25, 0.34 + speed / px(1900)));

function signedOffset(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  return (point.x - start.x) * (-dy / length) + (point.y - start.y) * (dx / length);
}

// Instruments stay where they are while the player sways a little, and follow calmly when the player really moves.
function steady(point, span) {
  const held = state.steadyBody;
  if (!held || held.voice !== state.activeVoice) state.steadyBody = { ...point, span, following: false, voice: state.activeVoice };
  else {
    const away = Math.hypot(point.x - held.x, point.y - held.y);
    if (away > span * 0.16) held.following = true;
    if (away < span * 0.03) held.following = false;
    if (held.following) {
      held.x += (point.x - held.x) * 0.16;
      held.y += (point.y - held.y) * 0.16;
    }
    held.span += (span - held.span) * 0.03;
  }
  return state.steadyBody;
}

function placeInstrument(hands, now, hologram, mode) {
  const torso = state.bodyPose && now - state.bodyPoseSeenAt < 450 && state.bodyPose.confidence > 0.28 ? state.bodyPose : null;
  if (!torso && !hands.length) return false;
  const { x, y, width, height } = view.camera;
  const span = torso?.shoulderSpan ?? state.steadyBody?.span ?? height * 0.36;
  if (neckVoices.has(mode)) {
    const side = state.swapHands ? -1 : 1;
    const playHand = hands.find((hand) => hand.id === "right");
    if (!torso && !playHand && !state.steadyBody) return false;
    const hip = torso ? { x: torso.shoulderCenter.x + side * span * 0.3, y: torso.shoulderCenter.y + span * 0.86 } : state.steadyBody ?? playHand.palm;
    const body = steady({ x: hip.x, y: Math.min(hip.y, y + height * 0.66) }, span);
    const neckHand = hands.find((hand) => hand.id === "left");
    hologram.setPose({ body, neck: neckHand?.palm ?? null, shoulderSpan: body.span, side });
    return true;
  }
  const center = torso ? { x: torso.shoulderCenter.x, y: torso.shoulderCenter.y + span * (mode === "drums" ? 0.95 : 1.05) } : state.steadyBody ?? { x: x + width / 2, y: y + height * 0.62 };
  const body = steady({ x: center.x, y: Math.min(center.y, y + height * (mode === "drums" ? 0.55 : 0.62)) }, span);
  hologram.setPose({ center: body, shoulderSpan: body.span });
  return true;
}

// The note of every string, or null for a string that stays silent in Easy Play.
export function easyNotes(mode, chord) {
  const voicing = mode === "bass" ? bassVoicing(chord) : soloSound() ? leadVoicing(chord) : mode === "metal" ? powerVoicing(chord) : guitarVoicing(chord);
  return voicing.map((midi) => midi === null ? null : frequencyOf(midi));
}

function updateChord(mode, position, now, hologram) {
  const zone = position === null ? state.chordZone ?? 0 : chordZoneAt(position, state.chordZone);
  const changed = zone !== state.chordZone;
  state.chordZone = zone;
  state.chord = chordsInKey(scaleNotes())[zone];
  guitarFretCopy.textContent = "";
  const notes = easyNotes(mode, state.chord);
  const recent = Math.max(...state.guitarStringLastPluckedAt);
  // Sliding while a solo note rings plays the next one without another strum. Guard against null muted strings.
  if (changed && soloSound() && now - recent < 900) {
    const soloIndex = notes.findIndex((note) => note !== null);
    if (soloIndex >= 0) {
      playNote(notes[soloIndex], mode, false, 0.7, null, 0, { string: soloIndex });
      state.guitarStringLastPluckedAt[soloIndex] = now;
      hologram.pluckString(soloIndex, 0.6);
    }
  }
  return notes;
}

// Free frets: all five left-hand fingertips track independently with sticky string locking and live pitch bend.
function updateFrets(mode, hand, segments, now, hologram) {
  const count = segments.length;
  const tuning = mode === "bass" ? bassTuning : guitarTuning;
  const found = Array(count).fill(null);
  const bends = Array(count).fill(0);
  if (hand) {
    const baseReach = Math.max(px(18), Math.min(px(36), hand.palmSpan * 0.42));
    const possible = [];
    for (const [fingerIndex, finger] of hand.fingertips.entries()) {
      const locked = fretLocks.get(fingerIndex);
      segments.forEach((segment, stringIndex) => {
        const hit = pointSegmentDistance(finger, segment.start, segment.end);
        const isLocked = locked?.stringIndex === stringIndex;
        const reach = isLocked ? baseReach * 1.4 : baseReach;
        if (hit.t <= 0.72 && hit.distance <= reach) {
          const offset = signedOffset(finger, segment.start, segment.end);
          possible.push({ ...hit, offset, score: isLocked ? hit.distance * 0.72 : hit.distance, fingerIndex, stringIndex, fret: fretForPosition(hit.t) });
        }
      });
    }
    const usedFingers = new Set();
    possible.sort((a, b) => a.score - b.score).forEach((contact) => {
      if (usedFingers.has(contact.fingerIndex) || found[contact.stringIndex]) return;
      usedFingers.add(contact.fingerIndex);
      const prevLock = fretLocks.get(contact.fingerIndex);
      const anchorOffset = prevLock && prevLock.stringIndex === contact.stringIndex ? prevLock.anchorOffset : contact.offset;
      const rawBend = Math.max(-1, Math.min(1, (contact.offset - anchorOffset) / px(26)));
      const bend = Math.abs(rawBend) > 0.16 ? rawBend : 0;
      fretLocks.set(contact.fingerIndex, { stringIndex: contact.stringIndex, anchorOffset });
      found[contact.stringIndex] = { ...contact, bend };
      bends[contact.stringIndex] = bend;
    });
    for (const fingerIndex of [...fretLocks.keys()]) {
      if (!usedFingers.has(fingerIndex)) fretLocks.delete(fingerIndex);
    }
  } else fretLocks.clear();

  for (let index = 0; index < count; index += 1) {
    const fret = found[index]?.fret ?? 0;
    if (fret !== state.guitarFretCandidates[index]) {
      state.guitarFretCandidates[index] = fret;
      state.guitarFretCandidateAt[index] = now;
    }
    if (found[index]) state.guitarFretCandidateContacts[index] = found[index];
    if (now - state.guitarFretCandidateAt[index] >= (fret ? 75 : 165) && state.guitarFrets[index] !== fret) {
      state.guitarFrets[index] = fret;
      state.guitarFretContacts[index] = fret ? state.guitarFretCandidateContacts[index] : null;
      if (mode !== "bass" && now - state.guitarStringLastPluckedAt[index] < 900) {
        const frequency = tuning[index] * 2 ** (fret / 12);
        playNote(frequency, mode, false, 0.68, null, 0, { string: index });
        hologram.pluckString(index, 0.58);
        guitarNoteCopy.textContent = guitarNoteName(frequency);
      }
    } else if (found[index] && state.guitarFrets[index] === fret) {
      state.guitarFretContacts[index] = found[index];
    }
    if (now - state.guitarStringLastPluckedAt[index] < 1800) {
      bendString(mode, index, Math.abs(bends[index]) * 1.5);
    }
  }
  const names = mode === "bass" ? ["E", "A", "D", "G"] : guitarStringNames;
  guitarFretCopy.textContent = state.guitarFrets.slice(0, count).flatMap((fret, index) => fret ? [`${names[index]} ${fret}`] : []).join(" · ");
  hologram.setFretting(state.guitarFretContacts.slice(0, count).filter(Boolean));
  return tuning.map((open, index) => open * 2 ** ((state.guitarFrets[index] || 0) / 12));
}

// Which strings a hand crossed since the last frame, in the order it reached them. `at` is 0 to 1 within the frame.
// Kept exported for geometry tests; playNeck also runs per-string perspective segmentCrossing across all 5 fingertips.
export function crossedStrings(from, to, segments) {
  const nut = segments[0].start;
  const bridge = segments[0].end;
  const length = Math.hypot(bridge.x - nut.x, bridge.y - nut.y) || 1;
  const along = { x: (bridge.x - nut.x) / length, y: (bridge.y - nut.y) / length };
  const position = (point) => ({ along: ((point.x - nut.x) * along.x + (point.y - nut.y) * along.y) / length, across: (point.x - nut.x) * -along.y + (point.y - nut.y) * along.x });
  const [start, end] = [position(from), position(to)];
  const movement = end.across - start.across;
  if (Math.abs(movement) < 0.01 || end.along < 0.35 || end.along > 1.5) return { crossed: [], movement };
  const crossed = segments.flatMap((segment, index) => {
    const place = (position(segment.end).across - start.across) / movement;
    return place > 0 && place <= 1 ? [{ index, at: place }] : [];
  });
  return { crossed: crossed.sort((a, b) => a.at - b.at), movement };
}

function playNeck(mode, hands, now, hologram) {
  const fretHand = hands.find((hand) => hand.id === "left");
  const playHand = hands.find((hand) => hand.id === "right");
  const segments = hologram.getStringSegments();
  if (!segments.length) return false;
  const nut = segments[0].start;
  const bridge = segments[0].end;
  const length = Math.hypot(bridge.x - nut.x, bridge.y - nut.y) || 1;
  const position = fretHand ? ((fretHand.palm.x - nut.x) * (bridge.x - nut.x) + (fretHand.palm.y - nut.y) * (bridge.y - nut.y)) / length ** 2 : null;
  const notes = state.assist ? updateChord(mode, position, now, hologram) : updateFrets(mode, fretHand, segments, now, hologram);
  if (!playHand?.previousFingertips) return false;

  const elapsed = seconds(playHand, now);
  const tips = playHand.fingertips;
  const prevTips = playHand.previousFingertips;
  const own = memoryOf(playHand);
  own.fistFrames = state.extras && playHand.closedFist ? (own.fistFrames ?? 0) + 1 : 0;

  // Palm-mute detection when right palm hovers directly near the bridge.
  const palmToBridge = segments.reduce((best, seg) => {
    const hit = pointSegmentDistance(playHand.palm, seg.start, seg.end);
    return hit.distance < best.distance ? hit : best;
  }, { distance: Infinity, t: 0 });
  const palmMuted = mode !== "bass" && palmToBridge.t >= 0.78 && palmToBridge.distance < Math.max(px(38), playHand.palmSpan * 0.7);

  // Per-string perspective-accurate crossing across all 5 fingertips (plus classic midpoint strum).
  const hitMap = new Map();
  let directionSum = 0;
  const candidates = [];
  for (let fingerIndex = 0; fingerIndex < tips.length; fingerIndex += 1) {
    if (prevTips[fingerIndex]) candidates.push({ from: prevTips[fingerIndex], to: tips[fingerIndex], fingerIndex });
  }
  if (prevTips[1] && prevTips[2]) {
    candidates.push({ from: middle(prevTips[1], prevTips[2]), to: middle(tips[1], tips[2]), fingerIndex: -1 });
  }

  for (const { from, to, fingerIndex } of candidates) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const speed = dist / elapsed;
    const minSpeed = fingerIndex === -1 ? px(190) : (mode === "bass" ? px(180) : px(200));
    if (speed < minSpeed) continue;
    // Slight 1-frame lead prediction so fast sweeps trigger right as the hand touches the string.
    const lead = { x: to.x + dx * 0.18, y: to.y + dy * 0.18 };
    segments.forEach((segment, index) => {
      const crossing = segmentCrossing(from, lead, segment.start, segment.end);
      const validCross = crossing && crossing.stringT >= 0.36 && crossing.stringT <= 1.15;
      const pointHit = !validCross ? pointSegmentDistance(to, segment.start, segment.end) : null;
      const prevDist = pointHit ? pointSegmentDistance(from, segment.start, segment.end).distance : Infinity;
      const grazed = pointHit && pointHit.t >= 0.42 && pointHit.distance < px(19) && prevDist > pointHit.distance + px(1.2);
      if (!validCross && !grazed) return;
      const key = `${playHand.id}-${fingerIndex}-${index}`;
      if (now - (rightFingerLast.get(key) || -Infinity) < 115) return;
      const existing = hitMap.get(index);
      if (!existing || speed > existing.speed) {
        hitMap.set(index, { index, speed, at: crossing?.movementT ?? 0.5, point: to, fingerIndex, key });
        directionSum += dy;
      }
    });
  }

  const hits = [...hitMap.values()].sort((a, b) => (directionSum < 0 ? b.index - a.index : a.index - b.index));
  const sound = (index, strength, delay, muted) => {
    if (notes[index] === null) return false;
    playNote(notes[index], mode, false, strength, null, state.audioContext.currentTime + delay, { string: index, ...(muted && { muted }) });
    hologram.pluckString(index, strength);
    state.guitarStringLastPluckedAt[index] = now;
    return true;
  };

  if (mode === "bass") {
    const pinched = state.extras && playHand.pinched && !playHand.wasPinched;
    if (!pinched && !hits.length) return false;
    if (now - own.playedAt < 95) return false;
    const hit = hits[0];
    if (hit && now - own.playedAt < 200 && Math.sign(directionSum) !== own.direction) return false;
    const nearest = segments.map((segment, index) => ({ index, ...pointSegmentDistance(playHand.index, segment.start, segment.end) })).sort((a, b) => a.distance - b.distance)[0];
    if (pinched && nearest.distance > px(130)) return false;
    const index = hit ? hit.index : nearest.index;
    const slapBoost = hit?.fingerIndex === 0 ? 1.18 : 1;
    const velocity = hit ? Math.max(0.48, Math.min(1.3, (0.42 + hit.speed / px(2100)) * slapBoost)) : 0.92;
    own.playedAt = now;
    own.direction = Math.sign(directionSum);
    if (hit) rightFingerLast.set(hit.key, now);
    sound(index, velocity, 0, false);
    strike(hit ? hit.point : playHand.index, now, velocity);
    guitarNoteCopy.textContent = `${guitarNoteName(notes[index])}${hit?.fingerIndex === 0 ? " slap" : ""}`;
    return true;
  }

  if (!hits.length) return false;
  if (hits.length === 1 && now - state.guitarStringLastPlayedAt[hits[0].index] < 200 && Math.sign(directionSum) !== own.direction) return false;
  const muted = own.fistFrames > 1 || palmMuted;
  const played = [];
  let mutedTouch = null;
  for (const hit of hits) {
    if (now - state.guitarStringLastPlayedAt[hit.index] < 65) continue;
    const velocity = Math.max(0.45, Math.min(1.25, 0.4 + hit.speed / px(2250)));
    const delay = played.length * 0.011;
    if (notes[hit.index] === null) {
      mutedTouch = hit;
      continue;
    }
    state.guitarStringLastPlayedAt[hit.index] = now;
    rightFingerLast.set(hit.key, now);
    if (sound(hit.index, velocity, Math.min(0.045, delay), muted)) played.push(hit);
  }
  // If the player plucked ONLY a string muted by Easy Play, give subtle tactile mute feedback instead of dead silence.
  if (!played.length && mutedTouch) {
    state.guitarStringLastPlayedAt[mutedTouch.index] = now;
    rightFingerLast.set(mutedTouch.key, now);
    playMutedTick(0.6);
    hologram.pluckString(mutedTouch.index, 0.25);
    const names = guitarStringNames;
    guitarNoteCopy.textContent = `${names[mutedTouch.index]} muted`;
    return true;
  }
  if (!played.length) return false;
  own.direction = Math.sign(directionSum);
  const topHit = played.at(-1);
  strike(topHit.point, now, Math.max(0.45, Math.min(1.25, 0.4 + topHit.speed / px(2250))));
  const firstSounding = notes.find((note) => note !== null) ?? notes[0];
  const label = state.assist && !soloSound() ? mode === "metal" ? `${guitarNoteName(firstSounding).replace(/\d/, "")}5` : state.chord.name : guitarNoteName(notes[topHit.index]);
  guitarNoteCopy.textContent = `${label}${muted ? " muted" : ""}`;
  return true;
}

// Which key is under a point. Easy play snaps to keys of the chosen scale.
function keyUnder(point, targets, hologram) {
  const exact = hologram.hitTest(point, targets);
  if (!exact) return null;
  return state.assist ? snapKey(exact.index, lowestKey, scaleNotes(), targets.length) : exact.index;
}

function playSynth(hands, now, hologram) {
  const targets = hologram.getKeyTargets();
  if (!targets.length) return false;
  let started = false;
  const present = new Set();
  const keyWidth = (targets.at(-1).point.x - targets[0].point.x) / (targets.length - 1);

  for (const hand of hands) {
    // 1. Pinch-to-play / smooth glissando / vertical brightness modulation.
    const pinchId = `${hand.id}-pinch`;
    const held = state.heldKeys.get(pinchId);
    if (hand.pinched) {
      let index = held?.index ?? null;
      if (index === null) {
        if (!hand.wasPinched) {
          index = keyUnder(hand.index, targets, hologram);
          if (index !== null) {
            started = true;
            strike(hand.index, now, 0.8);
          }
        }
      } else {
        const column = Math.max(0, Math.min(targets.length - 1, Math.round((hand.index.x - targets[0].point.x) / keyWidth)));
        const next = state.assist ? snapKey(column, lowestKey, scaleNotes(), targets.length) : column;
        if (next !== index && Math.abs(hand.index.x - targets[index].point.x) > keyWidth * (now - held.since < 140 ? 1.4 : 1.15)) {
          index = next;
          started = true;
        }
      }
      if (index !== null) {
        present.add(pinchId);
        const symbolAt = started || !held || now - held.symbolAt > 480 ? now : held.symbolAt;
        if (symbolAt === now) state.instrumentHologram?.raiseNote(hand.index, 0.6, now);
        const brightness = state.extras ? 1 - (hand.index.y - view.camera.y) / view.camera.height : 0.58;
        holdNote(pinchId, frequencyOf(lowestKey + index), brightness);
        state.heldKeys.set(pinchId, { index, brightness, since: held?.since ?? now, symbolAt });
        guitarNoteCopy.textContent = guitarNoteName(frequencyOf(lowestKey + index));
      }
    }

    // 2. Independent 5-finger tapping per hand for true 10-finger polyphonic synth chords.
    if (!hand.pinched && hand.previousFingertips && hand.previousPalm) {
      const own = memoryOf(hand);
      const speeds = strokes(hand, own, now);
      hand.fingertips.forEach((tip, fingerIndex) => {
        const fingerId = `${hand.id}-f${fingerIndex}`;
        const existing = state.heldKeys.get(fingerId);
        const prevTip = hand.previousFingertips[fingerIndex];
        const lifted = prevTip && (tip.y - prevTip.y) < -px(3);
        const target = keyUnder(tip, targets, hologram);
        if (existing) {
          if (lifted || target === null || target !== existing.index) {
            releaseNote(fingerId);
            state.heldKeys.delete(fingerId);
          } else {
            present.add(fingerId);
            const brightness = 1 - (tip.y - view.camera.y) / view.camera.height;
            holdNote(fingerId, frequencyOf(lowestKey + existing.index), brightness);
          }
          return;
        }
        if (target !== null && speeds[fingerIndex] > px(290) && !own.fingers[fingerIndex]) {
          own.fingers[fingerIndex] = { lowest: tip.y, at: now };
          present.add(fingerId);
          const brightness = 1 - (tip.y - view.camera.y) / view.camera.height;
          holdNote(fingerId, frequencyOf(lowestKey + target), brightness);
          state.heldKeys.set(fingerId, { index: target, brightness, since: now, symbolAt: now });
          strike(tip, now, strikeVelocity(speeds[fingerIndex]));
          guitarNoteCopy.textContent = guitarNoteName(frequencyOf(lowestKey + target));
          started = true;
        } else if (own.fingers[fingerIndex] && rearmed(own.fingers[fingerIndex], tip, speeds[fingerIndex], now)) {
          own.fingers[fingerIndex] = null;
        }
      });
    }
  }

  for (const id of [...state.heldKeys.keys()]) {
    if (present.has(id)) continue;
    releaseNote(id);
    state.heldKeys.delete(id);
  }
  hologram.holdKeys([...state.heldKeys.values()].map(({ index }) => index));
  guitarFretCopy.textContent = state.extras && state.heldKeys.size ? `BRIGHTNESS ${Math.round(Math.max(0, Math.min(1, [...state.heldKeys.values()][0].brightness)) * 100)}%` : "";
  return started;
}

function playPiano(hands, now, hologram) {
  const targets = hologram.getKeyTargets();
  let played = false;
  for (const hand of hands) {
    if (!hand.previousFingertips || !hand.previousPalm) continue;
    const own = memoryOf(hand);
    const elapsed = seconds(hand, now);
    const handSpeed = (hand.palm.y - hand.previousPalm.y) / elapsed;
    const speeds = strokes(hand, own, now);
    const fingers = hand.fingertips.map((tip, index) => {
      const rest = own.fingers[index];
      if (rest && rearmed(rest, tip, speeds[index], now)) own.fingers[index] = null;
      return { index, tip, speed: speeds[index] };
    });
    const striking = fingers.filter(({ index, speed }) => speed > px(310) && !own.fingers[index]);
    if (!striking.length || now - own.playedAt < 78) continue;
    const strongest = striking.reduce((best, finger) => finger.speed > best.speed ? finger : best);
    const wholeHand = state.extras && handSpeed > strongest.speed * 0.55 && fingers.filter(({ speed }) => speed > strongest.speed * 0.6).length >= 3;
    // Allow full multi-finger chords (up to all 5 tips including thumb) while rejecting slow neighbor drift.
    const chosen = wholeHand
      ? [striking.reduce((lowest, finger) => finger.tip.y > lowest.tip.y ? finger : lowest)]
      : striking.filter(({ speed }) => speed - Math.max(0, handSpeed) > (strongest.speed - Math.max(0, handSpeed)) * 0.62);
    const velocity = strikeVelocity(strongest.speed);
    const keys = new Set();
    for (const { tip } of chosen) {
      const key = keyUnder(tip, targets, hologram);
      if (key === null) continue;
      (state.assist && wholeHand ? triadFrom(key, lowestKey, scaleNotes(), targets.length) : [key]).forEach((index) => keys.add(index));
      strike(tip, now, velocity);
    }
    if (!keys.size) continue;
    own.playedAt = now;
    fingers.forEach(({ index, tip, speed }) => { if (speed > px(195)) own.fingers[index] = { lowest: tip.y, at: now }; });
    [...keys].forEach((index) => {
      playNote(frequencyOf(lowestKey + index), "piano", false, velocity / Math.sqrt(Math.max(1, keys.size * 0.6)));
      hologram.playKey(index, velocity);
    });
    guitarNoteCopy.textContent = [...keys].map((index) => guitarNoteName(frequencyOf(lowestKey + index))).join(" ");
    played = true;
  }
  return played;
}

const drumPitch = { kick: 78, snare: 240, tom: 150, floor: 110, cymbal: 6400, hat: 5200 };

function hitDrum(id, velocity, hologram, rim = false) {
  playNote(drumPitch[id], "drums", false, velocity, id, 0, { rim });
  hologram?.hitDrum(id, velocity);
  const label = { kick: "Kick", snare: "Snare", tom: "Tom", floor: "Floor tom", cymbal: "Crash", hat: "Hi-hat" }[id];
  guitarNoteCopy.textContent = rim ? `${label} rim` : label;
}

// The kick drum from the space bar or a pedal that sends it.
export function kickPedal() {
  hitDrum("kick", 1, state.instrumentHologram);
  const kick = state.instrumentHologram?.getDrumTargets().find(({ id }) => id === "kick");
  if (kick) strike(kick.point, performance.now(), 1);
}

function playDrums(hands, now, hologram) {
  const targets = hologram.getDrumTargets();
  const cymbalTargets = targets.filter((t) => t.id === "cymbal" || t.id === "hat");
  let played = false;
  for (const hand of hands) {
    // Pinching over a cymbal or hi-hat chokes its ring immediately.
    if (hand.pinched && hand.palm) {
      const choked = hologram.hitTest(hand.palm, cymbalTargets, 1.15);
      if (choked && chokeDrum(choked.id)) {
        guitarNoteCopy.textContent = `${choked.id === "hat" ? "Hi-hat" : "Crash"} choke`;
        strike(hand.palm, now, 0.55);
        continue;
      }
    }
    const own = memoryOf(hand);
    const elapsed = seconds(hand, now);
    const tipSpeeds = hand.previousFingertips ? strokes(hand, own, now) : [];
    const strikers = [];
    // Closed fists strike cleanly with the palm; open hands strike with all 5 individual fingertips for fast rolls.
    if (hand.palm && hand.previousPalm) {
      const norm = Math.max(0.06, hand.palmSpanNorm || 0.16);
      const down = (hand.palm.y - hand.previousPalm.y) / elapsed;
      const depth = ((hand.previousPalmDepth ?? 0) - (hand.palmDepth ?? 0)) / norm / elapsed;
      strikers.push({ point: hand.palm, prev: hand.previousPalm, down, speed: Math.max(down, depth > 3.2 ? depth * px(165) : 0) });
    }
    if (!hand.closedFist && hand.previousFingertips) {
      hand.fingertips.forEach((tip, index) => {
        strikers.push({ point: tip, prev: hand.previousFingertips[index], down: (tip.y - hand.previousFingertips[index].y) / elapsed, speed: tipSpeeds[index] });
      });
    }
    for (const striker of strikers) {
      if (striker.speed < px(300)) continue;
      const ahead = { x: striker.point.x + (striker.point.x - striker.prev.x) / elapsed * 0.025, y: striker.point.y + Math.max(0, striker.down) * 0.025 };
      const target = hologram.hitTest(striker.point, targets) || hologram.hitTest(ahead, targets) || hologram.hitTest(middle(striker.point, striker.prev), targets) || hologram.hitTest(ahead, targets, 1.32);
      if (!target) continue;
      // Debounce per hand + pad so a single fist strike never fires stacked double hits.
      const key = `${hand.id}-${target.id}`;
      if (now - (drumCooldown.get(key) || -Infinity) < 88) continue;
      drumCooldown.set(key, now);
      own.playedAt = now;
      const rim = target.id !== "kick" && target.id !== "cymbal" && target.id !== "hat" && target.distance > 0.72;
      const velocity = strikeVelocity(striker.speed);
      hitDrum(target.id, velocity, hologram, rim);
      strike(striker.point, now, velocity);
      played = true;
    }
  }
  return played;
}

// Says how to play until the first note sounds.
export function coach(mode) {
  state.coach = "how";
  showHint(instrumentInstructions[mode], voiceMarks[mode], 0);
}

// Returns whether a note was played. practice: the Academy is teaching this instrument.
export function updateInstrumentGestures(hands, now, hologram = state.instrumentHologram, practice = false) {
  const mode = practice ? academyLessons[state.academyLessonIndex]?.voice : state.activeMode;
  if (!hologram || !instrumentModes.has(mode) || hologram.getInstrument() !== mode) return false;
  if (!placeInstrument(hands, now, hologram, mode)) {
    if (!practice && state.coach !== "step back") {
      state.coach = "step back";
      showHint("Step back until the camera sees your shoulders.", voiceMarks[mode], 0);
    }
    return false;
  }
  if (state.coach === "step back") coach(mode);
  const played = neckVoices.has(mode) ? playNeck(mode, hands, now, hologram) : { synth: playSynth, piano: playPiano, drums: playDrums }[mode](hands, now, hologram);
  if (played && state.coach) {
    state.coach = null;
    hideHint();
  }
  return played;
}
