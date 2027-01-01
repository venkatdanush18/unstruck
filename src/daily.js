// Daily practice: five minutes of single fingers in front of the camera. What to play and what it means is in src/daily-plan.js.
import { playNote, silence } from "./audio.js";
import { celebrate, hush } from "./celebrate.js";
import { rgba, shown } from "./colors.js";
import { addPoints, cleanDays, compare, dayOf, nameOfFinger, planFor, pointsOf, rounds, streakOf, weakest, withDay } from "./daily-plan.js";
import { context } from "./dom.js";
import { frequencyOf } from "./harmony.js";
import { heardAt } from "./learn.js";
import { metronomeTick } from "./looper.js";
import { createPractice } from "./practice.js";
import { readPreference, savePreference } from "./preferences.js";
import { state } from "./state.js";
import { hideHint } from "./ui.js";
import { px } from "./view.js";

const key = "unstruck-daily";
const panel = document.querySelector("#daily");
const [step, title, says, hands, tip, primary, second] = [".daily-step", "h2", ".daily-says", ".daily-hands", ".tip", ".primary-button", ".second"].map((name) => panel.querySelector(name));
// Every finger has its own note of one friendly scale, so a round sounds like a tune.
const notes = [57, 55, 52, 50, 48, 60, 62, 64, 67, 69];
const leadIn = 4;
const days = () => cleanDays(readPreference(key, "[]"));
const capital = (text) => text[0].toUpperCase() + text.slice(1);

let practice = null;
let goBack = () => {};
let small = false;

// From left to right as the player sees their hands: left little finger to left thumb, right thumb to right little finger.
const order = [4, 3, 2, 1, 0, 5, 6, 7, 8, 9];
const marks = new Map(order.map((finger) => {
  const mark = document.createElement("span");
  mark.append(document.createElement("i"), document.createElement("b"));
  mark.style.setProperty("--tall", [0.62, 0.9, 1, 0.92, 0.7][finger % 5]);
  hands.append(mark);
  return [finger, mark];
}));

// One line for the start screen.
export function dailyNote(now = new Date()) {
  const list = days();
  const streak = streakOf(list, now);
  if (!streak) return "Five minutes, all ten fingers";
  return `${streak} ${streak === 1 ? "day" : "days in a row"}${list.at(-1).day === dayOf(now) ? " · done today" : ""}`;
}

export function startDaily() {
  hush();
  hideHint();
  state.coach = null;
  const before = days();
  practice = { plan: planFor(before), round: -1, fingers: Array.from({ length: 10 }, () => [0, 0]), run: null, ticked: 0, lostAt: null, done: false };
  state.daily = true;
  state.drill = tapped;
  // Single fingers are easiest to follow in the big camera picture, whatever the player uses for playing.
  small = !document.body.classList.contains("has-big-camera");
  document.body.classList.add("is-daily", "has-big-camera");
  panel.classList.remove("is-result");
  tip.hidden = true;
  second.hidden = true;
  primary.textContent = "Stop";
  primary.onclick = stop;
  panel.hidden = false;
  nextRound();
}

export function leaveDaily() {
  if (!state.daily) return;
  practice = null;
  state.daily = false;
  state.drill = null;
  document.body.classList.remove("is-daily");
  if (small) document.body.classList.remove("has-big-camera");
  panel.hidden = true;
}

const audioNow = () => state.audioContext.currentTime;

function nextRound() {
  practice.round += 1;
  const round = practice.plan[practice.round];
  if (!round) { finish(); return; }
  practice.run = createPractice({ steps: round.steps, bar: 4, length: round.steps.length, mode: "time", secondsPerBeat: round.pace });
  // The clock starts once the hands are there.
  Object.assign(practice, { startsAt: null, ticked: 0, lostAt: null });
  step.textContent = `Round ${practice.round + 1} of ${rounds}`;
  title.textContent = round.title;
  says.textContent = round.says;
  for (const [finger, mark] of marks) {
    mark.classList.toggle("is-out", !round.steps.some(({ id }) => id === finger));
    mark.style.setProperty("--share", 0);
  }
}

// Every tap of a single finger lands here, from play.js. hand: "left" or "right".
function tapped(hand, taps, now) {
  if (!practice?.run || practice.startsAt === null || practice.done) return;
  const first = hand === "left" ? 0 : 5;
  const at = heardAt(now);
  const wanted = practice.run.expected[0]?.id;
  // Neighbors often come along a little. When the asked finger is among them, it counts.
  const fingers = taps.map(({ finger }) => finger + first);
  const id = fingers.includes(wanted) ? wanted : fingers[0];
  if (id === undefined) return;
  const force = taps.find(({ finger }) => finger + first === id).force;
  playNote(frequencyOf(notes[id]), "piano", true, 0.5 + force * 0.4, null, 0, { quiet: true, sound: "grand", duration: 0.9 });
  const judged = practice.run.play(id, at);
  const mark = marks.get(id);
  mark.classList.remove("is-hit", "is-wrong");
  void mark.offsetWidth;
  if (judged) mark.classList.add(judged.verdict === "wrong" ? "is-wrong" : "is-hit");
}

const neededHands = () => {
  const ids = practice.run.notes.map(({ id }) => id);
  return [ids.some((id) => id < 5) && "left", ids.some((id) => id > 4) && "right"].filter(Boolean);
};

// Called for every picture while the practice is open.
export function updateDaily(now) {
  if (!practice?.run || practice.done) return;
  const { run, plan, round } = practice;
  const { pace } = plan[round];
  const there = state.poweredOff ? [] : state.trackedHands.map(({ id }) => id);
  const missing = neededHands().filter((id) => !there.includes(id));
  // Without the hand the time stands still, so nobody loses points for scratching their nose.
  if (missing.length) practice.lostAt ??= now;
  const waiting = practice.lostAt !== null && (practice.startsAt === null || now - practice.lostAt > 900);
  if (!missing.length) {
    if (practice.startsAt === null) { practice.startsAt = audioNow() + 0.3 + leadIn * pace; run.start(practice.startsAt); }
    else if (waiting) { practice.startsAt += (now - practice.lostAt) / 1000; run.start(practice.startsAt); }
    practice.lostAt = null;
  }
  const line = missing.length && waiting ? `Show your ${missing.length === 2 ? "hands" : `${missing[0]} hand`} to the camera, open and relaxed.` : plan[round].says;
  if (says.textContent !== line) says.textContent = line;
  if (practice.startsAt === null || waiting) return;

  const beat = (audioNow() - practice.startsAt) / pace;
  while (practice.ticked < run.notes.length + leadIn && practice.startsAt + (practice.ticked - leadIn) * pace < audioNow() + 0.12) {
    metronomeTick(practice.ticked % 4, Math.max(audioNow(), practice.startsAt + (practice.ticked - leadIn) * pace));
    practice.ticked += 1;
  }
  run.tick(heardAt(now) - 0.1);
  const points = pointsOf(run.notes);
  const wanted = run.expected[0]?.id;
  for (const [finger, mark] of marks) {
    mark.classList.toggle("is-now", finger === wanted);
    mark.style.setProperty("--share", points[finger][1] ? (points[finger][0] / points[finger][1]).toFixed(2) : 0);
  }
  drawTarget(run, beat, pace);
  if (run.done || beat > run.notes.length + 1) {
    practice.fingers = addPoints(practice.fingers, points);
    nextRound();
  }
}

// A ring closes on the real fingertip and is gone on the beat.
function drawTarget(run, beat, pace) {
  const upcoming = run.notes.filter((note) => !note.verdict).slice(0, 2);
  upcoming.forEach(({ id, beat: at }, index) => {
    const tipOf = state.trackedHands.find((hand) => hand.id === (id < 5 ? "left" : "right"))?.fingertips?.[id % 5];
    const left = (at - beat) * pace;
    if (!tipOf || left > 2) return;
    context.beginPath();
    context.arc(tipOf.x, tipOf.y, px(index ? 7 : 15), 0, Math.PI * 2);
    context.fillStyle = index ? rgba(shown.glow, 0.45) : rgba(shown.white, 0.9);
    context.fill();
    if (index) return;
    context.beginPath();
    context.arc(tipOf.x, tipOf.y, px(17 + Math.max(0, left) * 52), 0, Math.PI * 2);
    context.lineWidth = px(3.5);
    context.strokeStyle = rgba(shown.white, 0.85);
    context.stroke();
  });
}

// Stopping after a whole round still counts. Before that there is nothing to keep.
function stop() {
  if (practice.round > 0) finish();
  else goBack();
}

function finish() {
  practice.done = true;
  silence();
  const before = days();
  const entry = { day: dayOf(new Date()), pace: practice.plan[0].pace, fingers: practice.fingers.map(([points, asked]) => [Math.round(points * 100) / 100, asked]) };
  const saved = withDay(before, entry);
  savePreference(key, JSON.stringify(saved));
  document.dispatchEvent(new CustomEvent("progress-saved"));
  const { fingers, best } = compare(before, entry);
  const percent = (share) => `${Math.round(share * 100)}%`;
  const [points, asked] = entry.fingers.reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
  const streak = streakOf(saved, new Date());
  panel.classList.add("is-result");
  step.textContent = streak > 1 ? `${streak} days in a row` : "Practice done";
  title.textContent = best ? `Your ${nameOfFinger(best.finger)} is getting better` : before.some(({ day }) => day !== entry.day) ? "Well practiced" : "Your first practice";
  says.textContent = best ? `From ${percent(best.before)} to ${percent(best.now)} in time.` : `${percent(asked ? points / asked : 0)} of all taps in time. ${before.length ? "About the same as before." : "From the next practice on you see here which finger improves."}`;
  for (const { finger, now: share, before: old, gain } of fingers) {
    const mark = marks.get(finger);
    mark.classList.remove("is-now", "is-hit", "is-wrong");
    mark.classList.toggle("is-out", share === null);
    mark.classList.toggle("is-best", finger === best?.finger);
    mark.style.setProperty("--share", share ?? 0);
    mark.style.setProperty("--before", old ?? 0);
    mark.classList.toggle("has-before", old !== null);
    mark.querySelector("b").textContent = share === null ? "" : gain === null || Math.abs(gain) < 0.03 ? percent(share) : `${gain > 0 ? "+" : "−"}${Math.round(Math.abs(gain) * 100)}`;
    mark.title = share === null ? "" : `${capital(nameOfFinger(finger))}: ${percent(share)} in time`;
  }
  tip.textContent = `Next time your ${nameOfFinger(weakest(saved)[0])} gets extra practice.`;
  tip.hidden = false;
  primary.textContent = "Done";
  primary.onclick = () => goBack();
  second.hidden = false;
  primary.focus({ preventScroll: true });
  celebrate(best ? "crowd" : "few");
}

export function connectDaily(leave) {
  goBack = leave;
  second.addEventListener("click", startDaily);
}
