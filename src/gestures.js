// Turns tracked hands into instrument, lock and mode gestures.
import { updateAcademyLesson } from "./academy.js";
import { calibrationPanel, deckTools, deckZone, gestureCursor, gestureHint, toneControls, trashTarget } from "./dom.js";
import { restHands, updateInstrumentGestures } from "./play.js";
import { enterInstrument, returnToAirStrings } from "./session.js";
import {
  instrumentEntryMap, isInstrumentMode, state, voiceMarks, voiceNames,
} from "./state.js";
import {
  advancePendingGrab, beginOneHandPinch, cancelDrag, deckTargetAt, finishOneHandPinch, finishStringDraft,
  maybePluck, moveHeldString, pinchStartDistance, requiredPinchSpread,
} from "./strings.js";
import { showHint, updateDeck } from "./ui.js";
import { px, view } from "./view.js";

export function resetVoiceGesture() {
  state.voiceGestureKey = null;
  state.voiceGestureStartedAt = 0;
  state.voiceGestureAnchor = null;
  state.voiceGestureFired = false;
}

// While locked, no pose, key or deck button changes the instrument.
export function toggleVoiceLock() {
  state.voiceLocked = !state.voiceLocked;
  updateDeck();
  showHint(state.voiceLocked ? `${voiceNames[state.activeMode] || "AIR STRINGS"} LOCKED` : "INSTRUMENT UNLOCKED", "⊙", 1600);
}

export function updateVoiceLockGesture(currentHands, now) {
  if (!state.extras || !isInstrumentMode() || state.academyMode || currentHands.length < 2) {
    state.voiceLockGestureStartedAt = 0;
    state.voiceLockGestureAnchor = null;
    state.voiceLockGestureFired = false;
    return false;
  }
  const thumbs = currentHands.filter((hand) => hand.thumbsUp && !hand.openPalm).slice(0, 2);
  if (thumbs.length < 2) {
    state.voiceLockGestureStartedAt = 0;
    state.voiceLockGestureAnchor = null;
    state.voiceLockGestureFired = false;
    return false;
  }
  const lockPoint = { x: (thumbs[0].palm.x + thumbs[1].palm.x) / 2, y: (thumbs[0].palm.y + thumbs[1].palm.y) / 2 };
  if (!state.voiceLockGestureAnchor || Math.hypot(lockPoint.x - state.voiceLockGestureAnchor.x, lockPoint.y - state.voiceLockGestureAnchor.y) > px(72)) {
    state.voiceLockGestureStartedAt = now;
    state.voiceLockGestureAnchor = lockPoint;
    state.voiceLockGestureFired = false;
    // One picture that looks like two thumbs is a tracking slip, so playing goes on until the pose has held for a moment.
    return false;
  }
  if (now - state.voiceLockGestureStartedAt < 250) return false;
  if (!state.voiceLockGestureFired) showHint(state.voiceLocked ? "TWO THUMBS UP · HOLD TO UNLOCK" : "TWO THUMBS UP · HOLD TO LOCK", "⊙", 900);
  if (!state.voiceLockGestureFired && now - state.voiceLockGestureStartedAt >= 800) {
    state.voiceLockGestureFired = true;
    toggleVoiceLock();
  }
  return true;
}

// Poses pick an instrument from Air Strings. Inside an instrument they would misfire while playing
// (an open strumming hand looks like "four fingers"), so there they only count while Shift is held.
export function updateVoiceGesture(currentHands, now) {
  if (!state.extras || state.voiceLocked || (isInstrumentMode() && !state.switchHeld)) {
    resetVoiceGesture();
    return;
  }
  if (state.academyMode || (!isInstrumentMode() && state.activeMode !== "air-strings") || !state.musicActive || state.draft || state.drag || currentHands.some((hand) => hand.pinched)) {
    resetVoiceGesture();
    return;
  }
  if (currentHands.filter((hand) => hand.openPalm).length >= 2 || currentHands.filter((hand) => hand.thumbsUp).length >= 2) {
    resetVoiceGesture();
    return;
  }
  const match = instrumentEntryMap.find((gesture) => currentHands.some((hand) => hand.entryGesture === gesture.key));
  if (!match || match.voice === state.activeMode) {
    resetVoiceGesture();
    return;
  }
  const matchingHand = currentHands.find((hand) => hand.entryGesture === match.key);
  if (match.key !== state.voiceGestureKey || !state.voiceGestureAnchor || Math.hypot(matchingHand.palm.x - state.voiceGestureAnchor.x, matchingHand.palm.y - state.voiceGestureAnchor.y) > px(72)) {
    state.voiceGestureKey = match.key;
    state.voiceGestureStartedAt = now;
    state.voiceGestureAnchor = { ...matchingHand.palm };
    state.voiceGestureFired = false;
    showHint(`HOLD ${match.label} · ${voiceNames[match.voice]}`, voiceMarks[match.voice], 0);
    return;
  }
  if (state.voiceGestureFired || now - state.voiceGestureStartedAt < 600) return;
  state.voiceGestureFired = true;
  enterInstrument(match.voice);
}

// Both open palms in the upper half of the picture and well apart, or null.
export function raisedPalms(currentHands) {
  const { y, width, height } = view.camera;
  const palms = currentHands.filter((hand) => hand.openPalm && hand.palm.y < y + height * 0.55).slice(0, 2);
  return palms.length === 2 && Math.abs(palms[0].palm.x - palms[1].palm.x) > width * 0.24 ? palms : null;
}

let raised = null;

export function updateAirReturnGesture(currentHands, now) {
  const palms = state.extras && isInstrumentMode() && !state.academyMode && !state.voiceLocked ? raisedPalms(currentHands) : null;
  if (!palms) {
    raised = null;
    return false;
  }
  // Both palms have to stay still. An open strumming hand passes through this pose all the time, and must neither leave the
  // instrument nor lose notes, so playing goes on for the first moment.
  if (!raised || palms.some(({ palm }, index) => Math.hypot(palm.x - raised.at[index].x, palm.y - raised.at[index].y) > px(60))) {
    raised = { since: now, at: palms.map(({ palm }) => ({ ...palm })) };
    return false;
  }
  if (now - raised.since < 250) return false;
  if (now - raised.since >= 700) {
    raised = null;
    returnToAirStrings();
  } else showHint("RAISE + SPREAD BOTH OPEN PALMS · HOLD", "⌁", 900);
  return true;
}

// The deck sits below the camera picture, so hands cannot touch it directly. In Air Strings, the bottom strip of the
// picture stands in for the deck's lower row. While the sound panel is open, the whole picture stands in for the window.
export function updateDeckReach(currentHands) {
  const { x, y, width, height } = view.camera;
  const available = state.extras && state.activeMode === "air-strings" && !state.academyMode && !state.draft && !state.drag;
  let highlighted = null;
  let cursor = currentHands[0].index;
  for (const hand of currentHands) {
    const across = Math.max(0, Math.min(1, (hand.index.x - x) / width));
    const down = Math.max(0, Math.min(1, (hand.index.y - y) / height));
    const panelOpen = toneControls.classList.contains("is-open");
    hand.deckPoint = null;
    if (!available || (hand.pinched && hand.wasPinched) || (!panelOpen && down < 0.86)) continue;
    const row = deckTools.getBoundingClientRect();
    hand.deckPoint = panelOpen ? { x: across * window.innerWidth, y: down * window.innerHeight } : { x: row.left + across * row.width, y: row.top + row.height / 2 };
    const target = deckTargetAt(hand.deckPoint);
    if (highlighted && !target) continue;
    highlighted = target;
    cursor = hand.deckPoint;
  }
  deckZone.classList.toggle("is-active", currentHands.some((hand) => hand.deckPoint));
  if (highlighted !== state.deckHover) {
    state.deckHover?.classList.remove("is-hovered");
    highlighted?.classList.add("is-hovered");
    state.deckHover = highlighted;
  }
  return cursor;
}

function clearDeckReach() {
  state.deckHover?.classList.remove("is-hovered");
  state.deckHover = null;
  deckZone.classList.remove("is-active");
}

export function updateGestureState(currentHands, now) {
  state.trackedHands = currentHands;
  for (const hand of currentHands) {
    hand.previousIndexAt = hand.indexAt ?? now;
    // A hand that is only held in place has not been seen since. Its next real movement is measured from then, not from this frame.
    hand.indexAt = hand.seenAt ?? now;
  }
  const cursor = currentHands[0] && updateDeckReach(currentHands);
  if (cursor) {
    gestureCursor.style.left = `${cursor.x}px`;
    gestureCursor.style.top = `${cursor.y}px`;
    gestureCursor.classList.add("is-visible");
    gestureCursor.classList.toggle("is-pinched", currentHands.some((hand) => hand.pinched));
  } else {
    gestureCursor.classList.remove("is-visible", "is-pinched");
    clearDeckReach();
  }

  if (state.academyMode) {
    state.draft = null;
    cancelDrag();
    updateAcademyLesson(currentHands, now);
    for (const hand of currentHands) {
      hand.previousIndex = { ...hand.index };
      hand.wasPinched = hand.pinched;
    }
    return;
  }

  if (!state.musicActive) {
    state.draft = null;
    cancelDrag();
    for (const hand of currentHands) {
      hand.previousIndex = { ...hand.index };
      hand.wasPinched = hand.pinched;
    }
    return;
  }

  // Calibration asks for pinches, and a menu for a finger on a button, so nothing may play or switch while one is open.
  if (state.calibrationRun || calibrationPanel.classList.contains("is-open") || state.pointing) {
    restHands();
    state.draft = null;
    cancelDrag();
    for (const hand of currentHands) {
      hand.previousIndex = { ...hand.index };
      hand.wasPinched = hand.pinched;
    }
    return;
  }

  if (isInstrumentMode()) {
    if (updateVoiceLockGesture(currentHands, now)) {
      resetVoiceGesture();
      restHands();
    } else if (updateAirReturnGesture(currentHands, now)) restHands();
    else {
      updateVoiceGesture(currentHands, now);
      if (isInstrumentMode()) updateInstrumentGestures(currentHands, now, state.instrumentHologram);
    }
    for (const hand of currentHands) {
      hand.previousIndex = { ...hand.index };
      hand.wasPinched = hand.pinched;
    }
    return;
  }

  updateVoiceGesture(currentHands, now);
  if (isInstrumentMode()) {
    updateInstrumentGestures(currentHands, now, state.instrumentHologram);
    for (const hand of currentHands) {
      hand.previousIndex = { ...hand.index };
      hand.wasPinched = hand.pinched;
    }
    return;
  }

  if (currentHands.length === 0) {
    if (state.draft) finishStringDraft();
    cancelDrag();
    if (now - state.lastStringCreatedAt >= 1000) {
      state.pairCreateArmed = true;
      if (state.creationHintShown) gestureHint.classList.remove("is-visible");
      state.creationHintShown = false;
    }
    trashTarget.classList.remove("is-visible", "is-targeted");
    return;
  }

  const moveMode = state.extras && currentHands.some((hand) => hand.openPalm) && currentHands.some((hand) => hand.pinched);
  const pairPinched = currentHands.length >= 2 && currentHands[0].pinched && currentHands[1].pinched;

  if (pairPinched) {
    const first = currentHands[0];
    const second = currentHands[1];
    if (!state.draft && !state.pairCreateArmed) {
      if (!state.creationHintShown) {
        showHint("LET GO WITH BOTH HANDS FIRST", "⌁", 0);
        state.creationHintShown = true;
      }
      for (const hand of currentHands) {
        hand.pendingGrab = null;
        hand.previousIndex = { ...hand.index };
        hand.wasPinched = true;
      }
      return;
    }
    if (!state.draft) {
      const firstStart = first.pinchStart || first.index;
      const secondStart = second.pinchStart || second.index;
      const startGap = Math.hypot(firstStart.x - secondStart.x, firstStart.y - secondStart.y);
      if (startGap > pinchStartDistance()) {
        if (!state.creationHintShown) {
          showHint("RELEASE · PINCH BOTH HANDS CLOSE · THEN STRETCH", "↔", 0);
          state.creationHintShown = true;
        }
        for (const hand of currentHands) {
          hand.pendingGrab = null;
          hand.previousIndex = { ...hand.index };
          hand.wasPinched = true;
        }
        return;
      }
      cancelDrag();
      state.draft = {
        start: { ...firstStart },
        end: { ...secondStart },
        startGap,
        requiredSpread: requiredPinchSpread(startGap),
        maxGap: startGap,
        maxStart: { ...firstStart },
        maxEnd: { ...secondStart },
        hasSpread: false,
        since: now,
      };
      state.pairCreateArmed = false;
      showHint("NOW STRETCH THEM APART", "↔", 0);
    }
    const currentGap = Math.hypot(first.index.x - second.index.x, first.index.y - second.index.y);
    if (currentGap >= state.draft.requiredSpread) state.draft.hasSpread = true;
    if (currentGap > state.draft.maxGap) {
      state.draft.maxGap = currentGap;
      state.draft.maxStart = { ...first.index };
      state.draft.maxEnd = { ...second.index };
    }
    state.draft.start = { ...first.index };
    state.draft.end = { ...second.index };
    if (state.draft.hasSpread) showHint("LET GO", "＋", 0);
    for (const hand of currentHands) {
      hand.pendingGrab = null;
      hand.previousIndex = { ...hand.index };
      hand.wasPinched = true;
    }
    return;
  }

  if (state.draft) {
    const created = finishStringDraft();
    if (created) showHint("SWIPE ACROSS A STRING TO PLAY", "⌁", 2400);
  }
  if (currentHands.length >= 2 && currentHands.every((hand) => !hand.pinched) && now - state.lastStringCreatedAt >= 1000) {
    state.pairCreateArmed = true;
    if (state.creationHintShown) gestureHint.classList.remove("is-visible");
    state.creationHintShown = false;
  }

  for (const hand of currentHands) {
    if (state.extras && hand.pinched && !hand.wasPinched) beginOneHandPinch(hand, now, moveMode);
    if (hand.pinched && hand.pendingGrab) advancePendingGrab(hand, now);
    if (hand.pinched && state.drag && state.drag.handId === hand.id) moveHeldString(hand.index);
    if (!hand.pinched && hand.wasPinched) finishOneHandPinch(hand);
    if (!hand.pinched) hand.pendingGrab = null;
    if (!moveMode) maybePluck(hand, now);
    hand.previousIndex = { ...hand.index };
    hand.wasPinched = hand.pinched;
  }
}
