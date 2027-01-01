// Stage: the set list, the audience screen, filming, the sound check and the stop-all button.
import { audienceOpen, filming, onAudienceChange, playerShown, setPlayerShown, toggleAudience, toggleFilm } from "./audience.js";
import { playNote, silence } from "./audio.js";
import { showColor, shown } from "./colors.js";
import { health } from "./diagnostics.js";
import { clearRecordedTake, setMetronome, setTempo } from "./looper.js";
import { restHands } from "./play.js";
import { readPreference, savePreference } from "./preferences.js";
import { switchMode } from "./session.js";
import { cleanSong, moveSong, parseSetList, removeSong } from "./setlist-format.js";
import { isInstrumentMode, scaleModes, state, tone, voiceNames } from "./state.js";
import { loadSounds, setEasyPlay, showHint, toggleStagePanel, updateScaleUI, updateToneUI } from "./ui.js";
import { sentence } from "./words.js";

const find = (selector) => document.querySelector(selector);
const [rows, nameInput, pill, pillCount, pillName, checkList, checkButton, audienceButton, playerButton, filmButton, launchSet] =
  ["#set-rows", "#set-name", "#set-pill", "#set-count", "#set-song", "#check-list", "#check-button", "#audience-button", "#audience-player", "#film-button", "#launch-set-button"].map(find);
const filmButtons = [...document.querySelectorAll("[data-film]")];
const key = "unstruck-setlist";
let list = parseSetList(readPreference(key, "[]"));
let at = -1;
let checking = null;

export const hasSetList = () => list.length > 0;

function store(next) {
  ({ list, at } = next);
  if (!savePreference(key, JSON.stringify(list))) showHint("BROWSER STORAGE IS FULL OR BLOCKED · SET LIST NOT SAVED", "!", 2600);
  else document.dispatchEvent(new CustomEvent("setlist-saved"));
  drawList();
}

const place = (voice) => sentence(voiceNames[voice] ?? "AIR STRINGS");

function drawList() {
  rows.replaceChildren(...list.map((song, index) => {
    const row = document.createElement("li");
    row.classList.toggle("is-open", index === at);
    const button = (label, text, action, name) => {
      const made = Object.assign(document.createElement("button"), { type: "button", textContent: text, className: name });
      made.setAttribute("aria-label", label);
      made.addEventListener("click", action);
      return made;
    };
    const open = button(`Open ${song.name}`, "", () => openSong(index), "set-open");
    const title = Object.assign(document.createElement("strong"), { textContent: song.name });
    const about = Object.assign(document.createElement("small"), { textContent: `${place(song.voice)} · ${Math.round(song.tempo)} BPM` });
    open.append(title, about);
    const up = button(`Move ${song.name} up`, "↑", () => store(moveSong(list, index, -1, at)), "set-small");
    up.disabled = index === 0;
    row.append(open, up, button(`Remove ${song.name}`, "×", () => store(removeSong(list, index, at)), "set-small"));
    return row;
  }));
  pill.hidden = at < 0;
  pillCount.textContent = `${at + 1} of ${list.length}`;
  pillName.textContent = list[at]?.name ?? "";
  launchSet.hidden = !list.length;
}

// Remembers how everything is set right now as one song of the show.
function addSong() {
  const voice = isInstrumentMode() ? state.activeMode : "air-strings";
  const song = cleanSong({
    name: nameInput.value.trim() || `Song ${list.length + 1}`, voice, sound: state.sounds[voice], scale: scaleModes[state.activeScaleIndex].id,
    tempo: state.tempo, easyPlay: state.assist, color: shown.id, tone: { ...tone },
  });
  nameInput.value = "";
  store({ list: [...list, song], at: list.length });
  showHint(`${song.name} is in the set list`, "✓", 1600);
}

export function openSong(index) {
  const song = list[index];
  if (!song) return;
  at = index;
  if (state.layers || state.recording) clearRecordedTake();
  setMetronome(false);
  loadSounds({ [song.voice]: song.sound });
  state.activeScaleIndex = scaleModes.findIndex(({ id }) => id === song.scale);
  updateScaleUI();
  setTempo(song.tempo);
  Object.assign(tone, song.tone);
  updateToneUI();
  if (song.easyPlay !== state.assist) setEasyPlay(song.easyPlay, false, false);
  showColor(song.color);
  const locked = state.voiceLocked;
  state.voiceLocked = false;
  if (state.activeMode !== song.voice || state.academyMode) switchMode(song.voice);
  state.voiceLocked = locked;
  drawList();
  showHint(song.name, "♪", 1800);
}

// Returns false when there is no list, so that pedals can keep changing instruments.
export function stepSong(direction) {
  if (!list.length) return false;
  const next = at < 0 ? (direction > 0 ? 0 : list.length - 1) : at + direction;
  if (list[next]) openSong(next);
  else showHint(direction > 0 ? "THAT WAS THE LAST SONG" : "THIS IS THE FIRST SONG", "♪", 1600);
  return true;
}
export const firstVoice = () => list[0]?.voice;

export function stopEverything() {
  if (!state.audioContext) return;
  restHands();
  setMetronome(false);
  // Clears a loop that got out of hand as well. Playing works again right away.
  if (state.layers || state.recording) clearRecordedTake();
  silence();
  showHint("ALL SOUND STOPPED", "■", 1400);
}

const checks = [
  ["Light", () => health.light === null ? null : health.light >= 80 ? [true, "Good"] : [false, "Add light in front of you"]],
  ["Both hands", () => state.trackedHands.length >= 2 ? [true, "Seen"] : [false, "Hold up both hands"]],
  ["Tracking", () => !health.trackingFps ? null : health.trackingFps >= 24 ? [true, `${Math.round(health.trackingFps)} pictures a second`] : [false, `Only ${Math.round(health.trackingFps)} a second. Close other apps, add light`]],
  ["Sound", () => checking?.loud ? [true, "Coming out"] : [false, "Listening for the test note"]],
  // An estimate: a camera picture, the tracking, and the way out of the computer.
  ["Delay", () => { const delay = 45 + health.trackingTime + (health.latency ?? 0); return health.trackingTime ? delay < 110 ? [true, `About ${Math.round(delay)} ms`] : [false, `About ${Math.round(delay)} ms. Use wired headphones or speakers`] : null; }],
];

function toggleCheck() {
  if (checking) {
    window.clearInterval(checking.timer);
    checking = null;
    checkList.hidden = true;
    checkButton.textContent = "Start sound check";
    return;
  }
  checking = { loud: false, timer: window.setInterval(drawChecks, 250) };
  checkList.hidden = false;
  checkButton.textContent = "Close sound check";
  [220, 277.18, 329.63].forEach((frequency, index) => playNote(frequency, "piano", true, 0.8, null, state.audioContext.currentTime + 0.15 + index * 0.16, { sound: "grand" }));
  drawChecks();
}

const samples = new Float32Array(1024);
function drawChecks() {
  state.outputMeter?.getFloatTimeDomainData(samples);
  if (samples.some((sample) => Math.abs(sample) > 0.01)) checking.loud = true;
  checkList.replaceChildren(...checks.map(([name, read]) => {
    const [good, text] = read() ?? [null, "Checking"];
    const row = document.createElement("div");
    row.className = good ? "is-good" : good === false ? "is-bad" : "";
    row.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: text }));
    return row;
  }));
}

function drawButtons() {
  audienceButton.textContent = audienceOpen() ? "Close audience screen" : "Open audience screen";
  audienceButton.setAttribute("aria-pressed", String(audienceOpen()));
  playerButton.setAttribute("aria-checked", String(playerShown()));
  filmButton.textContent = filming() ? "Stop and save video" : "Film a video";
  filmButton.setAttribute("aria-pressed", String(filming()));
  filmButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(filming()));
    button.setAttribute("aria-label", filming() ? "Stop and save the video" : "Film a video");
  });
  document.body.classList.toggle("is-filming", filming());
}

export function connectStage() {
  // The account may bring songs from another computer. The song that is open now stays open.
  document.addEventListener("saves-loaded", () => {
    const now = JSON.stringify(list[at]);
    list = parseSetList(readPreference(key, "[]"));
    at = list.findIndex((song) => JSON.stringify(song) === now);
    drawList();
  });
  find("#stage-button").addEventListener("click", () => toggleStagePanel());
  find("#stage-close").addEventListener("click", () => toggleStagePanel(false));
  find("#set-form").addEventListener("submit", (event) => { event.preventDefault(); addSong(); });
  find("#set-previous").addEventListener("click", () => stepSong(-1));
  find("#set-next").addEventListener("click", () => stepSong(1));
  audienceButton.addEventListener("click", toggleAudience);
  playerButton.addEventListener("click", () => setPlayerShown(!playerShown()));
  [filmButton, ...filmButtons].forEach((button) => button.addEventListener("click", toggleFilm));
  checkButton.addEventListener("click", toggleCheck);
  find("#stop-all-button").addEventListener("click", stopEverything);
  onAudienceChange(drawButtons);
  drawButtons();
  drawList();
}
