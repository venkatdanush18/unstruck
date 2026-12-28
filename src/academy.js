// Lessons beside the live camera, a quick start with the three moves, and saved progress.
import { playNote } from "./audio.js";
import {
  academyBackButton, academyCanvas, academyCopy, academyEyebrow, academyLaunchCopy, academyNextButton,
  academyPanel, academyProgress, academyProgressLabel, academySkipButton, academyStatus,
  academyStatusCopy, academyTitle, academyTrashZone, guitarCanvas,
} from "./dom.js";
import { raisedPalms, resetVoiceGesture } from "./gestures.js";
import { stringCrossing } from "./geometry.js";
import { updateInstrumentGestures } from "./play.js";
import { getPitch } from "./music.js";
import { readPreference, savePreference } from "./preferences.js";
import { closeLessons, resetPlayState, showInstrumentHologram } from "./session.js";
import { academyLessons, basicLessons, quickLessons, state } from "./state.js";
import { cancelDrag, drawString, pinchStartDistance, requiredPinchSpread } from "./strings.js";
import { resizeCanvas } from "./tracking.js";
import { setSessionLabel, updateDeck } from "./ui.js";
import { cameraDiagonal, px, view } from "./view.js";
import { sentence } from "./words.js";

const progressKey = "resonance-academy-progress";
const fullPlan = () => state.extras ? academyLessons.map((lesson) => lesson.id) : basicLessons;

const readProgress = () => new Set(readPreference(progressKey).split(",").filter((id) => academyLessons.some((lesson) => lesson.id === id)));
const currentLesson = () => academyLessons[state.academyLessonIndex];
const isLastStep = () => state.academyPlanAt >= state.academyPlan.length - 1;

export function updateAcademyLaunchCopy() {
  const plan = fullPlan();
  const done = readProgress();
  academyLaunchCopy.textContent = `${plan.filter((id) => done.has(id)).length}/${plan.length}`;
}

export function setAcademyStatus(message, passed = false) {
  academyStatusCopy.textContent = sentence(message);
  academyStatus.classList.toggle("is-success", passed);
  if (!passed) return;
  state.academyLessonPassed = true;
  academyNextButton.disabled = false;
  academyNextButton.textContent = isLastStep() ? "Finish" : "Next";
  const lesson = currentLesson();
  if (lesson) savePreference(progressKey, [...readProgress().add(lesson.id)].join(","));
}

// Play lessons use the real instrument on the camera, positioned exactly as in a performance.
export const academyPracticeUsesField = () => currentLesson()?.type === "play";

const practiceString = () => {
  const { x, y, width, height } = view.camera;
  return { start: { x: x + width * 0.28, y: y + height * 0.52 }, end: { x: x + width * 0.72, y: y + height * 0.46 } };
};

export function drawAcademyPractice(now) {
  const lesson = currentLesson();
  if (lesson?.type === "air-play") drawString({ ...practiceString(), ...state.academyLessonState.pluck }, now);
  else if (lesson?.type === "create" && state.academyLessonState.line) drawString(state.academyLessonState.line, now, true);
}

export function showAcademyLesson() {
  state.academyLessonIndex = academyLessons.findIndex((lesson) => lesson.id === state.academyPlan[state.academyPlanAt]);
  const lesson = currentLesson();
  state.academyLessonPassed = false;
  state.academyLessonState = {};
  state.academyClapAt = 0;
  academyNextButton.disabled = true;
  academyNextButton.textContent = "Try it to go on";
  academyBackButton.disabled = state.academyPlanAt === 0;
  academySkipButton.hidden = false;
  academyEyebrow.textContent = "Lesson";
  academyTitle.textContent = lesson.title;
  academyCopy.textContent = lesson.prompt;
  academyProgressLabel.textContent = `${state.academyPlanAt + 1} of ${state.academyPlan.length}`;
  academyProgress.style.width = `${(state.academyPlanAt / state.academyPlan.length) * 100}%`;
  document.body.classList.toggle("is-trash-lesson", lesson.type === "trash");
  state.activeMode = lesson.voice || "air-strings";
  if (lesson.voice) state.activeVoice = lesson.voice;
  resetPlayState();
  guitarCanvas.classList.toggle("is-visible", lesson.type === "play");
  if (lesson.type === "play") showInstrumentHologram(lesson.voice);
  state.academyHologram?.setLesson(lesson.gesture || lesson.id, state.activeVoice);
  setAcademyStatus(lesson.live);
}

function showAcademyComplete() {
  state.academyPlanAt = state.academyPlan.length;
  state.academyLessonIndex = academyLessons.length;
  state.academyLessonPassed = true;
  state.activeMode = "air-strings";
  guitarCanvas.classList.remove("is-visible");
  document.body.classList.remove("is-trash-lesson");
  academyEyebrow.textContent = "Lessons";
  academyTitle.textContent = "Ready to play";
  academyCopy.textContent = "Strum, tap and pinch play every instrument. Lessons are under More whenever you want them.";
  academyProgressLabel.textContent = "Done";
  academyProgress.style.width = "100%";
  academySkipButton.hidden = true;
  state.academyHologram?.setLesson("complete", "guitar");
  setAcademyStatus("ALL STEPS DONE", true);
  academyNextButton.textContent = "Start playing";
}

let hologramLoading = null;

export function startAcademy(plan = "full") {
  const done = readProgress();
  state.academyPlan = plan === "quick" ? quickLessons : fullPlan();
  state.academyPlanAt = plan === "quick" ? 0 : Math.max(0, state.academyPlan.findIndex((id) => !done.has(id)));
  state.academyMode = true;
  state.musicActive = true;
  state.draft = null;
  cancelDrag();
  resetVoiceGesture();
  academyPanel.classList.add("is-open");
  academyPanel.setAttribute("aria-hidden", "false");
  updateDeck();
  resizeCanvas();
  showAcademyLesson();
  setSessionLabel(state.landmarker ? "LESSONS" : "LOADING HAND TRACKING", state.landmarker ? "is-ready" : "");
  hologramLoading ??= import("../instrument-renderer.js").then((module) => module.createInstrumentHologram(academyCanvas, { teaching: true })).then((hologram) => {
    state.academyHologram = hologram;
    const lesson = currentLesson();
    if (state.academyMode) hologram.setLesson(lesson ? lesson.gesture || lesson.id : "complete", state.activeVoice);
  }).catch((error) => {
    hologramLoading = null;
    console.error("Could not create the 3D Academy guide", error);
    academyCanvas.hidden = true;
  });
}

// Closes the Academy and leaves the camera, sound and tracking running.
export function leaveAcademy() {
  state.academyMode = false;
  state.academyLessonPassed = false;
  state.activeMode = "air-strings";
  guitarCanvas.classList.remove("is-visible");
  document.body.classList.remove("is-trash-lesson");
  academyPanel.classList.remove("is-open");
  academyPanel.setAttribute("aria-hidden", "true");
  updateAcademyLaunchCopy();
  resizeCanvas();
}

export function advanceAcademy() {
  if (!state.academyLessonPassed) return;
  if (state.academyPlanAt >= state.academyPlan.length) {
    closeLessons();
    return;
  }
  stepAcademy(1);
}

export function stepAcademy(direction) {
  state.academyPlanAt = Math.max(0, state.academyPlanAt + direction);
  if (state.academyPlanAt >= state.academyPlan.length) showAcademyComplete();
  else showAcademyLesson();
}

export function holdAcademyGesture(hand, now, statusCopy, holdTime = 700) {
  if (!state.academyLessonState.holdStartedAt || !state.academyLessonState.anchor
    || Math.hypot(hand.palm.x - state.academyLessonState.anchor.x, hand.palm.y - state.academyLessonState.anchor.y) > px(72)) {
    state.academyLessonState.holdStartedAt = now;
    state.academyLessonState.anchor = { ...hand.palm };
  }
  const elapsed = now - state.academyLessonState.holdStartedAt;
  if (elapsed >= holdTime) setAcademyStatus("THAT'S IT", true);
  else setAcademyStatus(`${statusCopy} · ${Math.max(1, Math.ceil((holdTime - elapsed) / 100) / 10).toFixed(1)}S`);
}

export function updateAcademyLesson(currentHands, now) {
  const lesson = currentLesson();
  if (!lesson) return;
  // A passed air-play string stays playable: it is the first sound a new player makes.
  if (state.academyLessonPassed && lesson.type !== "air-play" && lesson.type !== "play") return;
  if (lesson.type === "entry") {
    const hand = currentHands.find((candidate) => candidate.entryGesture === lesson.entryKey);
    if (hand) holdAcademyGesture(hand, now, lesson.live, 600);
    else resetAcademyHold(lesson.live);
    return;
  }
  if (lesson.type === "play") {
    if (updateInstrumentGestures(currentHands, now, state.instrumentHologram, true)) {
      setAcademyStatus("THAT'S IT", true);
    }
    return;
  }
  if (lesson.type === "lock") {
    const thumbs = currentHands.filter((hand) => hand.thumbsUp);
    if (thumbs.length >= 2) holdAcademyGesture({ palm: { x: (thumbs[0].palm.x + thumbs[1].palm.x) / 2, y: (thumbs[0].palm.y + thumbs[1].palm.y) / 2 } }, now, lesson.live, 800);
    else resetAcademyHold(lesson.live);
    return;
  }
  if (lesson.type === "air-return") {
    const palms = raisedPalms(currentHands);
    if (palms) holdAcademyGesture({ palm: { x: (palms[0].palm.x + palms[1].palm.x) / 2, y: (palms[0].palm.y + palms[1].palm.y) / 2 } }, now, lesson.live, 700);
    else resetAcademyHold(lesson.live);
    return;
  }
  if (lesson.type === "create") {
    const pair = currentHands.length >= 2 && currentHands[0].pinched && currentHands[1].pinched;
    if (pair) {
      const first = currentHands[0];
      const second = currentHands[1];
      const startGap = Math.hypot(first.pinchStart.x - second.pinchStart.x, first.pinchStart.y - second.pinchStart.y);
      state.academyLessonState.line = { start: { ...first.index }, end: { ...second.index } };
      const currentGap = Math.hypot(first.index.x - second.index.x, first.index.y - second.index.y);
      if (!state.academyLessonState.startedNear && startGap <= pinchStartDistance()) {
        state.academyLessonState.startedNear = true;
        state.academyLessonState.requiredSpread = requiredPinchSpread(startGap);
      }
      if (state.academyLessonState.startedNear && currentGap >= state.academyLessonState.requiredSpread) {
        state.academyLessonState.stretched = true;
        setAcademyStatus("GOOD · RELEASE BOTH HANDS");
      } else if (state.academyLessonState.startedNear) setAcademyStatus("KEEP STRETCHING APART");
      else setAcademyStatus("START BOTH PINCHES CLOSE");
      return;
    }
    if (state.academyLessonState.stretched && currentHands.length >= 2 && currentHands.every((hand) => !hand.pinched)) setAcademyStatus("THAT'S IT", true);
    else resetAcademyHold(lesson.live);
    return;
  }
  if (lesson.type === "air-play") {
    const { start, end } = practiceString();
    for (const hand of currentHands) {
      const crossing = hand.previousIndex && stringCrossing(hand.previousIndex, hand.index, start, end);
      if (typeof crossing !== "number") continue;
      const section = Math.min(4, Math.floor(crossing * 5));
      playNote(getPitch(Math.hypot(end.x - start.x, end.y - start.y) / cameraDiagonal(), section).hz, "guitar", false, 0.9);
      state.academyLessonState.pluck = { pluckUntil: now + 360, pluckStartedAt: now, pluckSection: section, pluckVelocity: 0.9 };
      setAcademyStatus("THAT'S IT", true);
      return;
    }
    return;
  }
  if (lesson.type === "move") {
    const openHand = currentHands.find((hand) => hand.openPalm);
    const pinchHand = currentHands.find((hand) => hand.pinched);
    if (openHand && pinchHand && openHand.id !== pinchHand.id) {
      if (!state.academyLessonState.moveAnchor) state.academyLessonState.moveAnchor = { ...pinchHand.index };
      if (Math.hypot(pinchHand.index.x - state.academyLessonState.moveAnchor.x, pinchHand.index.y - state.academyLessonState.moveAnchor.y) > px(52)) setAcademyStatus("MOVE GESTURE RECOGNIZED", true);
      else setAcademyStatus("MOVE YOUR PINCH HAND");
    } else {
      state.academyLessonState.moveAnchor = null;
      setAcademyStatus(lesson.live);
    }
    return;
  }
  if (lesson.type === "trash") {
    const hand = currentHands.find((candidate) => candidate.pinched);
    const trashZone = academyTrashZone;
    const zone = trashZone.getBoundingClientRect();
    if (hand) {
      if (!state.academyLessonState.dropStarted) {
        state.academyLessonState.dropStarted = true;
        state.academyLessonState.pinchStartedAt = now;
        state.academyLessonState.selected = false;
        state.academyLessonState.enteredBin = false;
      }
      if (now - state.academyLessonState.pinchStartedAt >= 1000) state.academyLessonState.selected = true;
      const inBin = hand.index.x >= zone.left && hand.index.x <= zone.right && hand.index.y >= zone.top && hand.index.y <= zone.bottom;
      trashZone.classList.toggle("is-targeted", state.academyLessonState.selected && inBin);
      if (state.academyLessonState.selected && inBin) state.academyLessonState.enteredBin = true;
      if (!state.academyLessonState.selected) setAcademyStatus(`HOLD · ${Math.max(0, (1000 - (now - state.academyLessonState.pinchStartedAt)) / 1000).toFixed(1)}S`);
      else setAcademyStatus(state.academyLessonState.enteredBin ? "IN BIN · RELEASE" : "SELECTED · MOVE TO BIN");
    } else if (state.academyLessonState.selected && state.academyLessonState.enteredBin) {
      trashZone.classList.remove("is-targeted");
      setAcademyStatus("TRASH GESTURE RECOGNIZED", true);
    } else {
      state.academyLessonState.dropStarted = false;
      trashZone.classList.remove("is-targeted");
      setAcademyStatus(lesson.live);
    }
    return;
  }
}

export function resetAcademyHold(message) {
  state.academyLessonState.holdStartedAt = 0;
  state.academyLessonState.anchor = null;
  setAcademyStatus(message);
}
