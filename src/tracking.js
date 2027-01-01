// MediaPipe hand and body tracking, and the main frame loop.
import { academyPracticeUsesField, drawAcademyPractice } from "./academy.js";
import { clearAlert, setAlert } from "./alerts.js";
import { collectCalibrationFrame } from "./calibration.js";
import { measureFrame, measureTracking } from "./diagnostics.js";
import { canvas, context, gestureCursor, video } from "./dom.js";
import { updateGestureState } from "./gestures.js";
import { createOneEuro, createOneEuro2D, labelHands, smoothPoint, stepOneEuro, stepOneEuro2D } from "./hands.js";
import {
  classifyInstrumentPose, isClosedFist, isOpenPalm, isPeaceSign, isPointSign, isRockSign,
  isThumbsUp, palmWidth,
} from "./poses.js";
import { isInstrumentMode, state, strings } from "./state.js";
import { drawHud } from "./hud.js";
import { updateLearn } from "./learn.js";
import { drawLearn } from "./learn-view.js";
import { showAudience } from "./audience.js";
import { drawMeters } from "./meters.js";
import { restHands } from "./play.js";
import { drawBand } from "./band/band.js";
import { drawnHands, readButtons } from "./clean-screen.js";
import { drawString } from "./strings.js";
import { smoothLevel } from "./smooth.js";
import { updateDaily } from "./daily.js";
import { startTracker } from "./tracker.js";
import { measureView, moveWithCamera, pointFromLandmark, px, view } from "./view.js";

// A hand that vanishes for a moment (a blink of the tracker) is held still this long before it counts as gone.
const holdLostHandFor = 180;
// Fast hands blur and vanish for longer, usually in the middle of a strum or a hit. Where they were is remembered, so the movement counts when they come back.
const rememberHandFor = 380;
const lastSeen = new Map();

export function resizeCanvas() {
  const before = { ...view.camera };
  measureView();
  const { left, top, width, height } = view.field;
  state.frameScale = Math.min(window.devicePixelRatio || 1, [2, 1.5, 1.25, 1][smoothLevel]);
  canvas.width = Math.round(width * state.frameScale);
  canvas.height = Math.round(height * state.frameScale);
  // Drawing uses page positions, so shift them to the canvas corner.
  context.setTransform(state.frameScale, 0, 0, state.frameScale, -left * state.frameScale, -top * state.frameScale);
  for (const string of strings) {
    string.start = moveWithCamera(string.start, before);
    string.end = moveWithCamera(string.end, before);
  }
}

const bodyVisibility = (point) => typeof point?.visibility === "number" ? point.visibility : 1;

export function updateBodyPose(landmarks, now, elapsed) {
  const seen = landmarks?.length && Math.min(bodyVisibility(landmarks[11]), bodyVisibility(landmarks[12])) >= 0.34;
  if (!seen) {
    if (now - state.bodyPoseSeenAt > 520) state.bodyPose = null;
    return;
  }
  const point = (index, previousKey) => smoothPoint(state.bodyPose?.[previousKey], pointFromLandmark(landmarks[index]), { unit: px(1), elapsed });
  const leftShoulder = point(11, "leftShoulder");
  const rightShoulder = point(12, "rightShoulder");
  const shoulderCenter = { x: (leftShoulder.x + rightShoulder.x) / 2, y: (leftShoulder.y + rightShoulder.y) / 2 };
  const shoulderSpan = Math.hypot(leftShoulder.x - rightShoulder.x, leftShoulder.y - rightShoulder.y);
  const wrist = (index, key) => bodyVisibility(landmarks[index]) > 0.5 ? point(index, key) : null;
  state.bodyPose = {
    leftShoulder, rightShoulder, shoulderCenter, shoulderSpan,
    leftWrist: wrist(15, "leftWrist"), rightWrist: wrist(16, "rightWrist"),
    confidence: Math.min(bodyVisibility(landmarks[11]), bodyVisibility(landmarks[12])),
  };
  state.bodyPoseSeenAt = now;
}

// Track all five fingertips per hand (thumb = 0, index = 1, middle = 2, ring = 3, pinky = 4).
const fingerLandmarks = [4, 8, 12, 16, 20];
const handFilters = new Map();

function filtersFor(id) {
  let bank = handFilters.get(id);
  if (!bank) {
    bank = {
      palm: createOneEuro2D(1.35, 0.036, 1.0),
      palmDepth: createOneEuro(1.25, 0.35, 1.0),
      wrist: createOneEuro2D(1.2, 0.028, 1.0),
      tips: fingerLandmarks.map(() => createOneEuro2D(1.85, 0.058, 1.0)),
      depths: fingerLandmarks.map(() => createOneEuro(1.4, 0.42, 1.0)),
    };
    handFilters.set(id, bank);
  }
  return bank;
}

export function readHands(result, now, elapsed) {
  const previous = new Map([...lastSeen].filter(([, hand]) => now - hand.seenAt < rememberHandFor && !hand.pinched));
  for (const hand of state.trackedHands) previous.set(hand.id, hand);
  const landmarksList = result.landmarks || [];
  const wrists = state.bodyPose && now - state.bodyPoseSeenAt < 300 ? { left: state.bodyPose.leftWrist, right: state.bodyPose.rightWrist } : null;
  const labelled = labelHands(landmarksList.map((landmarks, index) => {
    const category = result.handedness?.[index]?.[0];
    return { label: (category?.categoryName || (index ? "Left" : "Right")).toLowerCase(), score: category?.score ?? 0, wrist: pointFromLandmark(landmarks[0]) };
  }), wrists, state.handFlipVotes, state.trackedHands.map(({ side, wrist, doubt }) => ({ id: side, wrist, doubt, reach: px(220) })));
  state.handFlipVotes = labelled.flipVotes;
  const hands = landmarksList.map((landmarks, index) => {
    const id = state.swapHands ? { left: "right", right: "left" }[labelled.ids[index]] : labelled.ids[index];
    const prior = previous.get(id) || {};
    const fresh = !prior.seenAt || now - prior.seenAt > 260;
    const bank = filtersFor(id);
    const fingertips = fingerLandmarks.map((landmarkIndex, fingerIndex) => stepOneEuro2D(bank.tips[fingerIndex], pointFromLandmark(landmarks[landmarkIndex]), now, state.smoothing));
    const tipDepths = fingerLandmarks.map((landmarkIndex, fingerIndex) => stepOneEuro(bank.depths[fingerIndex], landmarks[landmarkIndex].z, now, state.smoothing));
    const indexPoint = fingertips[1];
    const palm = stepOneEuro2D(bank.palm, pointFromLandmark(landmarks[9]), now, state.smoothing);
    const palmDepth = stepOneEuro(bank.palmDepth, landmarks[9].z, now, state.smoothing);
    const wrist = stepOneEuro2D(bank.wrist, pointFromLandmark(landmarks[0]), now, state.smoothing);
    const knuckles = [landmarks[5], landmarks[17]].map(pointFromLandmark);
    const palmSpanNorm = palmWidth(landmarks);
    const pinchRatio = Math.hypot(landmarks[4].x - landmarks[8].x, landmarks[4].y - landmarks[8].y) / palmSpanNorm;
    const wasPinched = !fresh && Boolean(prior.pinched);
    const pinched = pinchRatio < state.sensitivity * (wasPinched ? 1.34 : 1);
    return {
      id, side: labelled.ids[index], doubt: labelled.doubts[index], wrist, previousWrist: fresh ? null : prior.wrist,
      seenAt: now, prevSeenAt: fresh ? now : prior.seenAt,
      index: indexPoint, indexAt: fresh ? now : prior.indexAt,
      fingertips, previousFingertips: fresh ? null : prior.fingertips,
      // Unsmoothed, for reading single fingers: smoothing holds the palm back more than the fingertips, which looks like a finger moving.
      raw: { fingertips: fingerLandmarks.map((landmarkIndex) => pointFromLandmark(landmarks[landmarkIndex])), palm: pointFromLandmark(landmarks[9]), wrist: pointFromLandmark(landmarks[0]) },
      landmarks,
      tipDepths, previousTipDepths: fresh ? null : prior.tipDepths,
      palm, previousPalm: fresh ? null : prior.palm,
      palmDepth, previousPalmDepth: fresh ? null : prior.palmDepth,
      palmSpan: Math.hypot(knuckles[0].x - knuckles[1].x, knuckles[0].y - knuckles[1].y),
      palmSpanNorm,
      pinchRatio, pinched, pinchStart: wasPinched && prior.pinchStart ? prior.pinchStart : pinched ? { ...indexPoint } : null,
      // A pinching hand with its other fingers up is not an open palm. Counting it as one made a single hand "move" strings.
      openPalm: !pinched && isOpenPalm(landmarks), closedFist: isClosedFist(landmarks), peaceSign: isPeaceSign(landmarks),
      pointSign: isPointSign(landmarks), rockSign: isRockSign(landmarks), thumbsUp: isThumbsUp(landmarks),
      entryGesture: classifyInstrumentPose(landmarks),
      wasPinched, previousIndex: fresh ? null : prior.index, uiTarget: fresh ? null : (prior.uiTarget || null), pendingGrab: fresh ? null : (prior.pendingGrab || null),
    };
  });
  for (const hand of hands) lastSeen.set(hand.id, hand);
  for (const prior of state.trackedHands) {
    if (hands.length >= 2 || hands.some((hand) => hand.id === prior.id) || now - prior.seenAt > holdLostHandFor) continue;
    hands.push({ ...prior, previousFingertips: prior.fingertips, previousTipDepths: prior.tipDepths, previousIndex: prior.index, previousPalm: prior.palm, previousPalmDepth: prior.palmDepth, previousWrist: prior.wrist });
  }
  return hands;
}

let failures = 0;
let lastBodyAt = -Infinity;
let bodyWorks = true;

// `at` is when the camera picture was taken up, not when its result arrived, so speeds are right however long tracking takes.
const handlers = {
  hands(result, at, milliseconds) {
    // The login and the setup check read the hands by themselves.
    if (state.handListener) { state.handListener(result, at); return; }
    if (state.poweredOff || state.atHome) return;
    const elapsed = at - state.lastTrackedAt;
    state.lastTrackedAt = at;
    measureTracking(milliseconds);
    try {
      const hands = readHands(result, at, elapsed);
      document.body.classList.toggle("has-hands", hands.length > 0);
      collectCalibrationFrame(result.landmarks || [], hands, at);
      readButtons(hands, at);
      updateGestureState(hands, at);
      failures = 0;
      clearAlert("tracking");
    } catch (error) { handlers.failed(error); }
  },
  body(landmarks, at) {
    updateBodyPose(landmarks, at, at - lastBodyAt);
    lastBodyAt = at;
  },
  failed(error) {
    failures += 1;
    if (failures === 1) console.error("Hand tracking failed on a frame", error);
    if (failures === 15) setAlert("tracking", "Hand tracking stopped working.", "Reload", () => window.location.reload());
  },
  bodyFailed(error) {
    console.warn("Body pose tracking stopped", error);
    bodyWorks = false;
    state.bodyPose = null;
    setAlert("pose", "Body tracking stopped, so instruments follow your hands only.", "Reload", () => window.location.reload());
  },
};

// The browser knows when the camera took each picture. Timing by that, and not by when the picture was looked at, makes speeds steady:
// the screen looks at a picture up to a sixtieth of a second late, and never equally late.
let takenAt = null;
let lastOffered = -Infinity;
function watchPictures() {
  video.requestVideoFrameCallback?.((now, { captureTime }) => {
    takenAt = captureTime > now - 250 && captureTime <= now ? captureTime : null;
    watchPictures();
  });
}
watchPictures();
function pictureTime(now) {
  state.exactPictures = takenAt !== null && takenAt > lastOffered + 1;
  return Math.max(lastOffered + 1, state.exactPictures ? takenAt : now);
}

export function drawFrame(now) {
  requestAnimationFrame(drawFrame);
  if (state.atHome) return;
  measureFrame(now);
  // Each camera picture is tracked exactly once. Screens refresh faster than cameras, and tracking a repeat only adds delay.
  if (state.landmarker && !state.poweredOff && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    if (video.currentTime !== state.lastVideoTime) {
      // The shoulders only place the instrument, and they barely move. Looking for them on every other picture took time away from the hands.
      const settled = state.bodyPose && state.trackedHands.length > 0;
      const wantBody = bodyWorks && now - state.lastPoseDetectionAt >= (settled ? (smoothLevel > 1 ? 400 : 190) : 66);
      const at = pictureTime(now);
      if (state.landmarker.offer(video, at, wantBody)) {
        lastOffered = at;
        state.lastVideoTime = video.currentTime;
        if (wantBody) state.lastPoseDetectionAt = now;
      }
    }
  } else gestureCursor.classList.remove("is-visible", "is-pinched");
  // With no pictures coming in, nothing would let go of a held note.
  if (now - state.lastTrackedAt > 400) restHands();

  const { left, top, width, height } = view.field;
  context.clearRect(left, top, width, height);
  drawMeters(now);
  drawBand(now);
  if (state.instrumentHologram) state.instrumentHologram.setHands(drawnHands() ? state.trackedHands : [], view.camera);
  if (state.daily) updateDaily(now);
  else if (state.instrumentHologram && (state.academyMode ? academyPracticeUsesField() : isInstrumentMode())) {
    state.instrumentHologram.render(now);
    // Taken before the labels are drawn: the audience sees the player and the hologram, not the help.
    showAudience();
    drawHud(state.instrumentHologram, now);
    if (state.learning) {
      updateLearn(now);
      drawLearn(state.instrumentHologram, now, state.chordZone);
    }
  } else state.instrumentHologram?.renderNotes(now);
  if (state.academyMode) {
    state.academyHologram?.render(now);
    drawAcademyPractice(now);
  } else if (state.activeMode === "air-strings") {
    if (state.learning) updateLearn(now);
    for (const string of strings) drawString(string, now);
    if (state.draft) drawString(state.draft, now, true);
    showAudience(canvas);
  }
}

let loading = null;

// Safe to call early and often: the launch screen starts it so that tracking is ready when the player is.
export function loadHandTracker() {
  loading ??= startTracker(handlers).then((tracker) => { state.landmarker = tracker; }).catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}
