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
import { drawMeters } from "./meters.js";
import { restHands } from "./play.js";
import { drawString } from "./strings.js";
import { startTracker } from "./tracker.js";
import { measureView, moveWithCamera, pointFromLandmark, px, view } from "./view.js";

// A hand that vanishes for a moment (a blink of the tracker) is held still this long before it counts as gone.
const holdLostHandFor = 180;

export function resizeCanvas() {
  const before = { ...view.camera };
  measureView();
  const { left, top, width, height } = view.field;
  state.frameScale = Math.min(window.devicePixelRatio || 1, 2);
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
    if (now - state.bodyPoseSeenAt > 360) state.bodyPose = null;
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

function readHands(result, now, elapsed) {
  const previous = new Map(state.trackedHands.map((hand) => [hand.id, hand]));
  const landmarksList = result.landmarks || [];
  const wrists = state.bodyPose && now - state.bodyPoseSeenAt < 220 ? { left: state.bodyPose.leftWrist, right: state.bodyPose.rightWrist } : null;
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
    const elapsed = at - state.lastTrackedAt;
    state.lastTrackedAt = at;
    measureTracking(milliseconds);
    try {
      const hands = readHands(result, at, elapsed);
      document.body.classList.toggle("has-hands", hands.length > 0);
      collectCalibrationFrame(result.landmarks || []);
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

export function drawFrame(now) {
  requestAnimationFrame(drawFrame);
  measureFrame(now);
  // Each camera picture is tracked exactly once. Screens refresh faster than cameras, and tracking a repeat only adds delay.
  if (state.landmarker && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    if (video.currentTime !== state.lastVideoTime) {
      const wantBody = bodyWorks && now - state.lastPoseDetectionAt >= 66;
      if (state.landmarker.offer(video, now, wantBody)) {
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
  if (state.instrumentHologram && (state.academyMode ? academyPracticeUsesField() : isInstrumentMode())) {
    state.instrumentHologram.render(now);
    drawHud(state.instrumentHologram, now);
  } else state.instrumentHologram?.renderNotes(now);
  if (state.academyMode) {
    state.academyHologram?.render(now);
    drawAcademyPractice(now);
  } else if (state.activeMode === "air-strings") {
    for (const string of strings) drawString(string, now);
    if (state.draft) drawString(state.draft, now, true);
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
