// Learn: a song on the hologram that waits for the player, or runs in time and says what was early, late or missed.
import { chordZoneCount, chordZoneSpan, frequencyOf, chordsInKey, guitarVoicing, powerVoicing } from "./harmony.js";
import { handDrumFingers, handDrums, sitarStrings, sitarZoneCount, strokeNames, swara } from "./indian.js";
import { keepDrone } from "./indian-sounds.js";
import { playNote, silence } from "./audio.js";
import { cueNote } from "./band/band.js";
import { levels } from "./band/song.js";
import { celebrate, hush } from "./celebrate.js";
import { metronomeTick, setMetronome, setTempo, stopLoop, stopRecording } from "./looper.js";
import { easyNotes } from "./play.js";
import { fingerDrums } from "./fingers.js";
import { clearMisses, showMiss } from "./misses.js";
import { createPractice, nextStep, tipFor } from "./practice.js";
import { readPreference, savePreference } from "./preferences.js";
import { saveStars, starsOf } from "./progress.js";
import { familyOf, lowestKey, partFor, pathFor } from "./songs.js";
import { scaleModes, state, voiceNames } from "./state.js";
import { hideHint, setEasyPlay, setExtras, showHint, toggleSound, toggleToneControls, updateDeck, updateScaleUI } from "./ui.js";

const find = (id) => document.querySelector(`#learn-${id}`);
const [title, place, track, tapButton, waitButton, timeButton, speedButton, listenButton, countIn, result] = ["title", "place", "track", "tap", "wait", "time", "speed", "listen", "count", "result"].map(find);
const speeds = [0.5, 0.75, 1];
// From a movement to the picture's time stamp. Longer where the browser only says when a picture arrived, not when it was taken.
const cameraDelay = () => state.exactPictures ? 0.012 : 0.045;

export const learn = { voice: null, song: null, part: null, run: null, mode: "wait", speed: 1, range: null, listening: false, startsAt: null, shownBeat: 0, cheers: [], lastStroke: -Infinity, holding: null };
let before = null;
let timer = null;
let backing = [];
let planned = 0;
let openPath = () => {};
export const onLeave = (action) => { openPath = action; };

const audioNow = () => state.audioContext.currentTime;
const pace = () => 60 / (learn.song.tempo * learn.speed);
const heard = () => (state.audioContext.outputLatency || state.audioContext.baseLatency || 0);
// What the player heard at the moment of a movement, on the audio clock.
export const heardAt = (now) => audioNow() - (performance.now() - now) / 1000 - heard() - cameraDelay();

// Starts one lesson. The instrument has to be open already.
export function startSong(voice, song) {
  before ??= { scale: state.activeScaleIndex, assist: state.assist, extras: state.extras, tempo: state.tempo, locked: state.voiceLocked };
  if (state.recording) stopRecording();
  stopLoop();
  setMetronome(false);
  toggleSound(false);
  toggleToneControls(false);
  Object.assign(learn, { voice, song, part: partFor(song, voice), range: null, speed: 1, mode: firstMode(voice, song) });
  timeButton.textContent = song.parts ? "Real notes" : "In time";
  // The lit places are chords and notes of the song's key, so the key and Easy play belong to the lesson and are put back afterwards.
  state.learning = true;
  state.activeScaleIndex = learn.part.scale;
  updateScaleUI();
  if (state.extras) setExtras(false, false);
  setEasyPlay(true, false, false);
  state.onPlayed = played;
  title.textContent = song.title;
  find("back").textContent = song.parts ? "‹ Band" : "‹ Songs";
  document.body.classList.add("is-learning");
  updateDeck();
  begin();
}

// Nobody starts with an empty stage: the very first songs on an instrument, and the first show, are played with "Just tap".
const realNotes = "unstruck-band-notes";
function firstMode(voice, song) {
  if (song.parts) return readPreference(realNotes) === "1" ? "time" : "tap";
  return song.kind === "basic" || pathFor(voice).some(({ id, kind }) => kind === "song" && starsOf(voice, id)) ? "wait" : "tap";
}

export function begin({ mode = learn.mode, speed = learn.speed, range = learn.range, listening = false } = {}) {
  if (!learn.song) return;
  // A band never stops for one player.
  if (learn.song.parts && mode === "wait") mode = "time";
  if (learn.song.parts) savePreference(realNotes, mode === "time" ? "1" : "0");
  state.anyTap = mode === "tap" && !listening;
  stopTimer();
  if (learn.listening || learn.song.parts || learn.song.ensemble) silence();
  hush();
  const { steps, length } = learn.part;
  Object.assign(learn, { mode, speed, range, listening, cheers: [], lastStroke: -Infinity, help: null, streak: 0, streakFrom: null });
  learn.run = createPractice({ steps, bar: learn.song.bar, length, mode: listening || learn.song.parts ? "time" : mode === "tap" ? "wait" : mode, secondsPerBeat: pace(), from: range?.from ?? 0, to: range?.to ?? length });
  result.hidden = true;
  clearMisses();
  learn.startsAt = null;
  learn.shownBeat = (range?.from ?? 0) - (learn.run.mode === "wait" ? 1 : learn.song.bar);
  hideHint();
  // The band starts when the player lifts a hand, so nobody misses the count-in while the camera still wakes up.
  learn.holding = learn.song.parts && !listening ? performance.now() : null;
  if (learn.holding) showHint("LIFT YOUR HANDS · THE BAND STARTS WITH YOU", "⌁", 0);
  else if (learn.run.mode === "time") startClock();
  else if (mode === "tap") showHint("Tap with any finger. Every tap plays the next note.", "⌁", 6000);
  updateBar();
}

// Switched off in the middle of a song: back to its start, silent, and in the same way of playing afterwards.
export function pauseLearn() {
  window.clearTimeout(finishing);
  finishing = null;
  const { mode } = learn;
  if (learn.song.parts) { stopTimer(); silence(); return; }
  begin({ mode: mode === "tap" ? mode : "wait", listening: false });
  learn.mode = mode;
}

// One bar of clicks, then the song. Everything is planned on the audio clock.
function startClock() {
  const { song, run, part, listening } = learn;
  const beat = pace();
  setTempo(song.tempo * learn.speed);
  learn.startsAt = audioNow() + 0.25 + song.bar * beat;
  run.start(learn.startsAt);
  const inside = (at) => at >= run.from && at < run.to;
  const plan = [];
  const add = (at, action) => plan.push({ at: learn.startsAt + (at - run.from) * beat, action });
  for (let count = 0; count < song.bar; count += 1) add(run.from - song.bar + count, (at) => metronomeTick(count, at));
  const quiet = (frequency, voice, velocity, id, beats, sound) => (at) => playNote(frequency, voice, true, velocity, id, at, { sound, duration: beats * beat * 1.05, quiet: true });
  const family = familyOf(learn.voice);
  if (song.parts || song.ensemble) {
    playBand(add, inside, beat);
    if (song.ensemble || song.drone) add(run.from - song.bar, () => keepDrone("sitar", learn.startsAt + (run.to - run.from) * beat - 6));
  }
  else if (song.kind === "basic" || (!song.melody.length && family !== "chords")) for (let at = run.from; at < run.to; at += 1) add(at, (when) => metronomeTick(Math.round(at) % song.bar, when));
  else {
    // The band: whatever the player is not playing. A bass, soft drums, and the tune when the player has the chords or the beat.
    const chords = chordsInKey(scaleModes[part.scale].notes);
    if (family !== "drums") {
      for (let at = run.from; at < run.to; at += 1) {
        const inBar = Math.round(at) % song.bar;
        add(at, quiet(200, "drums", inBar === 0 ? 0.62 : 0.42, inBar === 0 || (song.bar === 4 && inBar === 2) ? "kick" : "hat", 1, "studio"));
        if (song.bar === 4 && inBar % 2) add(at, quiet(200, "drums", 0.4, "snare", 1, "studio"));
      }
    }
    if (learn.voice !== "bass") for (const { beat: at, length, id } of song.harmony) if (inside(at)) add(at, quiet(frequencyOf(28 + (chords[id].root - 4 + 12) % 12), "bass", 0.55, null, length, "finger"));
    if (family !== "keys") for (const { beat: at, length, id } of song.melody) if (inside(at)) add(at, quiet(frequencyOf(id), "piano", 0.6, null, Math.max(1, length), "grand"));
  }
  if (listening) for (const note of run.notes) add(note.beat, (at) => demonstrate(note, at));
  backing = plan.sort((a, b) => a.at - b.at);
  planned = 0;
  timer = window.setInterval(planAhead, 25);
}

function planAhead() {
  const now = audioNow();
  const until = now + (document.hidden ? 1.2 : 0.14);
  while (planned < backing.length && backing[planned].at < until) {
    if (backing[planned].at > now - 0.1) backing[planned].action(backing[planned].at);
    planned += 1;
  }
}

function stopTimer() {
  window.clearInterval(timer);
  timer = null;
}

// "Listen": the app plays the part itself, and the hologram moves with it.
function demonstrate(note, at) {
  window.setTimeout(() => { if (learn.listening) note.verdict = "good"; }, Math.max(0, (at - audioNow()) * 1000));
  soundOut(note, at);
}
function soundOut(note, at, level = 1) {
  const { voice, run } = learn;
  const show = (action) => window.setTimeout(() => { if (learn.run === run) action(state.instrumentHologram); }, Math.max(0, (at - audioNow()) * 1000));
  if (familyOf(voice) === "keys") {
    playNote(frequencyOf(note.id), voice, true, 0.85 * level, null, at, { duration: note.length * pace(), quiet: true });
    show((hologram) => hologram?.playKey(note.id - lowestKey, 0.8));
  } else if (familyOf(voice) === "drums") {
    playNote(200, voice, true, 0.9 * level, note.id, at, { quiet: true });
    show((hologram) => hologram?.hitDrum(note.id, 0.9));
  } else if (voice === "sitar") {
    playNote(frequencyOf(sitarStrings(note.id, scaleModes[learn.part.scale].notes)[3]), voice, true, 0.85 * level, null, at, { string: 3, quiet: true, duration: Math.max(1.2, note.length * pace() * 1.3) });
    show((hologram) => { state.chordZone = note.id; hologram?.pluckString(3, 0.8); });
  } else {
    const strings = easyNotes(voice, chordsInKey(scaleModes[learn.part.scale].notes)[note.id]);
    const sounding = voice === "bass" ? [0] : strings.map((_, index) => index);
    sounding.forEach((index) => { if (strings[index]) playNote(strings[index], voice, true, 0.8 * level, null, at + index * 0.012, { string: index, quiet: true }); });
    show((hologram) => sounding.forEach((index) => { if (strings[index]) hologram?.pluckString(index, 0.8); }));
  }
}

// Everybody in the band except the player. The figures on the stage move with their own notes.
function playBand(add, inside, beat) {
  const { song, voice: mine, part } = learn;
  const chords = chordsInKey(scaleModes[part.scale].notes);
  for (const [voice, notes] of Object.entries(song.band ?? song.ensemble)) {
    if (voice === mine) continue;
    for (const { beat: from, length, id } of notes) {
      if (!inside(from)) continue;
      add(from, (at) => {
        const settings = { quiet: true, duration: length * beat * 1.02 };
        const level = levels[voice] * (from % 1 ? 0.8 : 1);
        if (familyOf(voice) === "drums") playNote(200, voice, true, level, id, at, { ...settings, sound: voice === "drums" ? "studio" : "classic" });
        else if (voice === "sitar") playNote(frequencyOf(id), voice, true, level, null, at, { quiet: true, string: 3, sound: "classic", duration: Math.max(1.4, length * beat * 1.3) });
        else if (voice === "harmonium") playNote(frequencyOf(id), voice, true, level, null, at, { ...settings, sound: "soft" });
        else if (voice === "piano" || voice === "synth") playNote(frequencyOf(id), voice, true, level, null, at, settings);
        else if (voice === "bass") playNote(frequencyOf(28 + (chords[id].root - 4 + 12) % 12), voice, true, level, null, at, { ...settings, sound: "finger" });
        else (voice === "metal" ? powerVoicing : guitarVoicing)(chords[id]).forEach((midi, index) => { if (midi !== null) playNote(frequencyOf(midi), voice, true, level, null, at + index * 0.011, { ...settings, string: index }); });
        if (song.parts) cueNote(voice, id, 0.8, performance.now() + Math.max(0, (at + heard() - audioNow()) * 1000), from);
      });
    }
  }
}

// A player who is stuck gets shown the note: its sound, its place on the instrument and one short sentence. Nobody has to ask.
const stuckAfter = 6500;
function helpStuck(now) {
  const { run, help } = learn;
  if (state.fitting) { learn.help = null; return; }
  if (!run.next || !state.trackedHands.length || state.poweredOff || state.trackedHands.some(({ pinched }) => pinched && learn.voice === "synth")) { if (help) help.since = now; return; }
  if (!help || help.note !== run.next) { learn.help = { note: run.next, since: now, shown: 0 }; return; }
  if (now - help.since < stuckAfter && !(run.next.tries >= 3 && !help.shown)) return;
  help.since = now;
  help.shown += 1;
  const at = audioNow() + 0.05;
  for (const note of run.expected) soundOut(note, at, 0.7);
  showHint(state.anyTap ? "Lift a finger and tap it down, as if on a table." : howTo(run.next.id), "⌁", 5200);
}
function howTo(id) {
  const name = nameOf(id);
  const family = familyOf(learn.voice);
  if (family === "keys") return learn.voice === "synth" ? `Listen: this is ${name}. Pinch on the bright key.` : `Listen: this is ${name}. Lift one finger over the bright key and tap down.`;
  if (handDrums[learn.voice]) {
    const side = handDrumFingers[learn.voice].left.includes(id) ? "left" : "right";
    return `Listen: this is ${name}. Tap with your ${side} ${["thumb", "index finger", "middle finger", "ring finger", "little finger"][handDrumFingers[learn.voice][side].indexOf(id)]}.`;
  }
  if (family === "neck") return learn.zone === id ? `You are on ${name}. Now pluck with your right index finger.` : `This is ${name}. Move your left hand to the bright part of the neck.`;
  if (family === "drums") {
    const finger = ["thumb", "index finger", "middle finger", "ring finger", "little finger"][fingerDrums.right.indexOf(id)] ?? "left ring finger";
    return state.fingers ? `Listen: this is ${name}. Tap with your ${finger}.` : `Listen: this is ${name}. Come straight down on the bright ring.`;
  }
  return learn.zone === id ? `You are on ${name}. Now ${learn.voice === "bass" ? "pluck" : "sweep down over the strings"} with your right hand.` : `This is ${name}. Move your left hand to the bright part of the neck.`;
}
// Four missed notes in a row: the song was too fast. It goes back to that bar and runs slower, or waits.
function easeOff() {
  const { run, song, speed, range } = learn;
  const slower = speeds[speeds.indexOf(speed) - 1];
  const bar = Math.max(run.from, Math.floor((learn.streakFrom ?? run.from) / song.bar) * song.bar);
  begin({ speed: slower ?? speed, mode: slower ? "time" : "wait", range: bar > 0 || range ? { from: bar, to: run.to, eased: true } : null });
  showHint(slower ? `Let’s take it slower, at ${Math.round(slower * 100)}%.` : "No hurry. From here the song waits for you.", "⌁", 3600);
}

// Every note the player plays lands here.
function played({ id, now, point, force = 1 }) {
  if (!learn.run || learn.listening || learn.holding || !result.hidden) return;
  if (id !== null && ["chords", "neck"].includes(familyOf(learn.voice))) {
    // One strum crosses the strings over a few pictures. It is still one strum.
    const same = now - learn.lastStroke < 140;
    learn.lastStroke = now;
    if (same) return;
  }
  const at = heardAt(now);
  const judged = learn.run.play(id, at);
  if (id === null) for (const note of judged?.group ?? (learn.run.mode === "time" ? learn.run.around(at) : [])) soundOut(note, audioNow(), Math.min(1.15, 0.45 + force * 0.6));
  if (id === null && judged && learn.run.mode === "wait") singAlong(judged.note.beat);
  if (!judged) return;
  if (judged.verdict === "wrong") showWhere(judged.note.id, point, now);
  if (judged.verdict !== "wrong") { Object.assign(learn, { streak: 0, streakFrom: null }); if (learn.help?.shown) hideHint(); }
  const names = { good: learn.run.mode === "wait" ? "Good" : Math.abs(judged.offset) < 0.05 ? "Perfect" : "Good", early: "Early", late: "Late", wrong: `Try ${nameOf(judged.note.id)}` };
  cheer(names[judged.verdict], judged.verdict, now, point);
  updateBar();
  if (learn.run.done && !learn.song.parts) finishSoon();
}

// Where the note was, seen from where the player's hand came down.
function showWhere(id, point, now) {
  const hologram = state.instrumentHologram;
  const family = familyOf(learn.voice);
  if (!hologram) return;
  if (family === "keys") showMiss(point, hologram.getKeyTargets()[id - lowestKey]?.point, now);
  else if (family === "drums") showMiss(point, hologram.getDrumTargets().find((target) => target.id === id)?.point, now);
  else {
    // The strumming hand was right. It is the other hand that has to move along the neck.
    const strings = hologram.getStringSegments();
    if (!strings.length || state.chordZone === null) return;
    const [{ start, end }, last] = [strings[0], strings.at(-1)];
    const [from, to] = chordZoneSpan;
    const place = (zone) => {
      const share = from + (to - from) * (zone + 0.5) / (learn.voice === "sitar" ? sitarZoneCount : chordZoneCount);
      return { x: (start.x + last.start.x) / 2 + ((end.x + last.end.x) - (start.x + last.start.x)) / 2 * share, y: (start.y + last.start.y) / 2 + ((end.y + last.end.y) - (start.y + last.start.y)) / 2 * share };
    };
    showMiss(place(state.chordZone), place(id), now);
  }
}

// Chords or drums alone are not a song yet. In "Just tap" every tap also brings the piece of the tune up to the next one.
function singAlong(from) {
  const { song, run, voice } = learn;
  if (["keys", "neck"].includes(familyOf(voice))) return;
  const [singer, tune] = song.melody.length ? ["piano", song.melody] : Object.entries(song.ensemble ?? {}).find(([other]) => ["sitar", "harmonium"].includes(other)) ?? [];
  if (!tune) return;
  const until = run.next?.beat ?? run.to;
  for (const { beat, length, id } of tune) if (beat >= from && beat < until) playNote(frequencyOf(id), singer, true, 0.55, null, audioNow() + (beat - from) * pace(), { quiet: true, duration: Math.max(1, length) * pace(), ...(singer === "sitar" && { string: 3 }) });
}

export function nameOf(id) {
  const family = familyOf(learn.voice);
  const { notes } = scaleModes[learn.part.scale];
  if (learn.voice === "sitar") return swara(Math.round(sitarStrings(id, notes)[3]), notes);
  if (learn.voice === "harmonium") return swara(id, notes);
  if (strokeNames[id]) return strokeNames[id];
  if (family === "drums") return { kick: "the kick", snare: "the snare", tom: "the tom", floor: "the floor tom", cymbal: "the crash", hat: "the hi-hat" }[id];
  if (family === "keys") return ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][id % 12];
  const chord = chordsInKey(scaleModes[learn.part.scale].notes)[id];
  return learn.voice === "guitar" ? chord.name : `${chord.name.replace(/m$|dim$/, "")}${learn.voice === "metal" ? "5" : ""}`;
}

function cheer(text, verdict, now, point) {
  learn.cheers.push({ text, verdict, at: now, point });
  if (learn.cheers.length > 4) learn.cheers.shift();
}

// Called on every frame while a song is open.
export function updateLearn(now) {
  const { run } = learn;
  if (!run || !result.hidden) return;
  if (learn.holding) {
    const ready = state.trackedHands.length > 0 && !state.poweredOff;
    if (!ready) learn.holding = now;
    if (now - learn.holding > 500) { learn.holding = null; hideHint(); if (state.anyTap && run.notes.length) showHint("Tap any finger when the light lands. You are always in tune.", "⌁", 9000); if (!run.notes.length) showHint("PINCH BOTH HANDS, PULL A STRING OUT, THEN TOUCH IT", "⌁", 9000); startClock(); }
    return;
  }
  learn.cheers = learn.cheers.filter((word) => now - word.at < 900);
  state.learnTarget = ["chords", "neck"].includes(familyOf(learn.voice)) ? run.next?.id ?? null : null;
  if (run.mode === "wait") {
    learn.shownBeat += (run.beatAt(0) - learn.shownBeat) * 0.16;
    helpStuck(now);
    countIn.hidden = true;
    return;
  }
  const at = audioNow() - heard();
  learn.shownBeat = run.beatAt(at);
  const left = Math.ceil(run.from - learn.shownBeat);
  countIn.hidden = left < 1 || left > learn.song.bar;
  if (!countIn.hidden && countIn.textContent !== String(learn.song.bar - left + 1)) countIn.textContent = String(learn.song.bar - left + 1);
  if (learn.listening) {
    if (learn.shownBeat > run.to + 0.5) begin({ listening: false });
    else updateBar();
    return;
  }
  const missed = run.tick(at - 0.1);
  if (missed.length && learn.cheers.at(-1)?.verdict !== "missed") cheer("Missed", "missed", now, null);
  if (missed.length) {
    learn.streakFrom ??= missed[0].beat;
    learn.streak += missed.length;
    if (learn.streak >= 4 && !learn.song.parts && !run.done && state.trackedHands.length && !state.pointing) { easeOff(); return; }
  }
  updateBar();
  if (run.done && learn.shownBeat >= (learn.song.parts ? run.to - 2 : 0) || learn.shownBeat > run.to) finishSoon();
}

let finishing = null;
function finishSoon() {
  if (finishing) return;
  const { run } = learn;
  finishing = window.setTimeout(() => {
    finishing = null;
    if (learn.run === run && state.learning) finish();
  }, 700);
}

function finish() {
  stopTimer();
  const { run, voice, song, range, speed } = learn;
  const outcome = run.result();
  const mode = learn.mode;
  // Practicing two bars is not finishing a song. Slow practice earns up to two stars, so the third means full speed.
  const stars = range ? 0 : speed < 1 ? Math.min(2, outcome.stars) : outcome.stars;
  if (stars && !song.parts) saveStars(voice, song.id, stars);
  if (song.parts) { takeBow(outcome); return; }
  result.querySelector(".songs").textContent = "All songs";
  const path = pathFor(voice);
  const following = path[path.findIndex(({ id }) => id === song.id) + 1];
  result.querySelector("h2").textContent = range ? (outcome.score >= 0.8 ? "You have it" : "Getting there") : mode !== "time" ? "You played it" : outcome.stars === 3 ? "Beautiful" : outcome.stars === 2 ? "Well played" : "Good try";
  const starRow = result.querySelector(".stars");
  starRow.hidden = Boolean(range);
  starRow.dataset.stars = String(stars);
  starRow.setAttribute("aria-label", `${stars} of 3 stars`);
  const { good, early, late, missed } = outcome.tally;
  const words = [[good, "on time"], [early, "early"], [late, "late"], [missed, "missed"]].filter(([count]) => count).map(([count, name]) => `${count} ${name}`);
  result.querySelector(".tally").textContent = mode === "tap" ? "A whole song, from the first note to the last" : mode === "wait" ? `${Math.round(outcome.score * 100)}% right the first time` : words.join(" · ");
  result.querySelector(".tip").textContent = mode === "tap" ? "Now find the notes yourself. The song waits for each one." : tipFor(familyOf(voice), outcome, mode);
  // Always the same two buttons. "Play again" already takes the next small step, and says which one it is.
  const step = nextStep({ mode, speed, range, score: outcome.score, hard: outcome.hard });
  const again = { label: range ? step.whole ? "Whole song" : "Once more" : "Play again", note: step.note, act: () => begin(step.begin) };
  const next = range && !step.whole ? { label: "Whole song", note: "", act: () => begin({ range: null, speed: range.eased ? speed : 1 }) }
    : following ? { label: "Next song", note: following.title, act: () => startSong(voice, following) } : null;
  offer(again, next, step.done && next ? "next" : "again");
  if (!range && outcome.score >= 0.65) celebrate(outcome.score >= 0.85 ? "crowd" : "few");
  result.hidden = false;
  result.querySelector(".is-best").focus({ preventScroll: true });
}

// best: the button that is lit, and that the song goes on with by itself.
function offer(again, next, best, goesOn = true) {
  const buttons = { again: result.querySelector(".again"), next: result.querySelector(".next") };
  for (const [name, choice] of Object.entries({ again, next })) {
    const button = buttons[name];
    button.hidden = !choice;
    button.className = `${name} ${name === best ? "primary-button is-best" : "ghost-button"}`;
    if (!choice) continue;
    button.querySelector("strong").textContent = choice.label;
    button.querySelector("small").textContent = choice.note ?? "";
    button.onclick = choice.act;
  }
  goOnByItself(goesOn ? { again, next }[best].act : null);
}

// The song waits, then runs slowly, then faster. The player stands in front of the camera, so the next step comes without a click.
// Touching the mouse or a key stops the countdown, and it stands still while no hand is in the picture.
let countdown = null;
const goOnAfter = 6000;
function stayHere() {
  window.clearInterval(countdown);
  countdown = null;
  result.querySelector(".is-best")?.style.removeProperty("--filled");
}
function goOnByItself(action) {
  stayHere();
  if (!action) return;
  const button = result.querySelector(".is-best");
  const { run } = learn;
  let left = goOnAfter;
  countdown = window.setInterval(() => {
    if (learn.run !== run || result.hidden || state.poweredOff) { stayHere(); return; }
    // A finger on a button is choosing for itself.
    if (!state.trackedHands.length || document.hidden || result.querySelector(".is-held")) return;
    left -= 100;
    button.style.setProperty("--filled", String(1 - left / goOnAfter));
    if (left > 0) return;
    stayHere();
    action();
  }, 100);
}

// After a song with the band there is applause for everyone, and the way to another place on the stage.
function takeBow({ stars, tally, score }) {
  const free = !learn.run.notes.length;
  const { good, early, late, missed } = tally;
  result.querySelector("h2").textContent = free || stars === 3 ? "The crowd loves you" : stars === 2 ? "What a band" : "Your first show";
  const row = result.querySelector(".stars");
  row.hidden = free;
  row.dataset.stars = String(Math.max(1, stars));
  row.setAttribute("aria-label", `${Math.max(1, stars)} of 3 stars`);
  result.querySelector(".tally").textContent = free ? learn.song.title : `${good + early + late} of ${good + early + late + missed} notes with the band`;
  result.querySelector(".tip").textContent = free ? "Try another place in the band." : tipFor(familyOf(learn.voice), { tally, score }, "time");
  const real = learn.mode === "tap" && !free;
  offer({ label: "Play again", act: () => begin() }, real ? { label: "Real notes", note: "Play the instrument itself", act: () => begin({ mode: "time" }) } : learn.speed < 1 ? null : { label: "Play slower", note: "", act: () => begin({ speed: 0.75 }) }, "again", false);
  result.querySelector(".songs").textContent = "Change places";
  celebrate(free || stars >= 2 ? "crowd" : "few");
  result.hidden = false;
  result.querySelector(".is-best").focus({ preventScroll: true });
}

function updateBar() {
  const { run, song, listening, mode, speed, range } = learn;
  const bars = Math.ceil(learn.part.length / song.bar);
  const beat = Math.max(run.from, Math.min(run.to - 0.01, run.mode === "wait" ? run.beatAt(0) : learn.shownBeat));
  const text = `Bar ${Math.floor(beat / song.bar) + 1} of ${bars}${range && !range.eased ? " · hard part" : ""}`;
  if (place.textContent !== text) place.textContent = text;
  track.style.transform = `scaleX(${(run.done ? 1 : (beat - run.from) / (run.to - run.from)).toFixed(3)})`;
  tapButton.setAttribute("aria-pressed", String(!listening && mode === "tap"));
  waitButton.setAttribute("aria-pressed", String(!listening && mode === "wait"));
  timeButton.setAttribute("aria-pressed", String(!listening && mode === "time"));
  listenButton.setAttribute("aria-pressed", String(listening));
  speedButton.querySelector("strong").textContent = `${Math.round(speed * 100)}%`;
}

export function leaveLearn() {
  if (!state.learning) return;
  stopTimer();
  window.clearTimeout(finishing);
  finishing = null;
  silence();
  state.learning = false;
  state.learnTarget = null;
  state.anyTap = false;
  state.onPlayed = null;
  hideHint();
  Object.assign(learn, { song: null, run: null, listening: false, cheers: [], holding: null });
  result.hidden = true;
  countIn.hidden = true;
  document.body.classList.remove("is-learning");
  state.activeScaleIndex = before.scale;
  updateScaleUI();
  setExtras(before.extras, false);
  setEasyPlay(before.assist, false, false);
  setTempo(before.tempo);
  before = null;
  updateDeck();
}

export const nextSpeed = () => begin({ speed: speeds[(speeds.indexOf(learn.speed) + 1) % speeds.length], listening: learn.listening });
export const changeSpeed = (direction) => begin({ speed: speeds[Math.max(0, Math.min(speeds.length - 1, speeds.indexOf(learn.speed) + direction))], listening: learn.listening });

export function connectLearn() {
  result.addEventListener("pointermove", stayHere);
  window.addEventListener("keydown", stayHere, true);
  tapButton.addEventListener("click", () => begin({ mode: "tap" }));
  waitButton.addEventListener("click", () => begin({ mode: "wait" }));
  timeButton.addEventListener("click", () => begin({ mode: "time" }));
  listenButton.addEventListener("click", () => begin({ listening: !learn.listening }));
  speedButton.addEventListener("click", nextSpeed);
  find("again").addEventListener("click", () => begin());
  find("back").addEventListener("click", () => openPath());
  result.querySelector(".songs").addEventListener("click", () => openPath());
}

export const describe = (voice) => voiceNames[voice][0] + voiceNames[voice].slice(1).toLowerCase();
