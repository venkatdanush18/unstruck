// Makes a short video for Instagram or YouTube out of a film. It happens on the Recordings page, after playing, with the camera and the
// hand tracking off, so it can never slow down a performance. The film plays once from start to end while the video is written.
// The result goes to the downloads. Unstruck posts nothing.
import { clipLayout, clipTypes, lengthsFor, livelyStart } from "./clip-format.js";
import { startLaunchPreview, stopLaunchPreview } from "./launch.js";
import { hand, loadFilm } from "./library.js";
import { ordinary } from "./mp4.js";
import { clock, fileName, peaksOf } from "./recording-format.js";
import { recordingFile } from "./recordings-store.js";
import { decode } from "./take.js";
import { labelFont } from "./view.js";

const find = (selector) => document.querySelector(selector);
const [dialog, canvas, strip, slider, lengthRow, words, playButton, saveButton, note, range] =
  ["#clip-maker", "#clip-picture", "#clip-wave", "#clip-start", "#clip-lengths", "#clip-words", "#clip-play", "#clip-save", "#clip-note", "#clip-range"].map(find);
const shapeButtons = [...document.querySelectorAll("[data-clip-shape]")];
const picture = canvas.getContext("2d", { alpha: false });
const player = Object.assign(document.createElement("video"), { playsInline: true, preload: "auto" });
const glow = Object.assign(document.createElement("canvas"), { width: 12, height: 20 });
const cut = document.createElement("canvas");
let sound = null;
let clip = null;
let saving = null;

const kind = clipTypes.find(({ type }) => window.MediaRecorder?.isTypeSupported(type));
const end = () => Math.min(clip.seconds, clip.start + clip.length);

function drawTitle({ x, y, size, align }, share) {
  const text = words.value.trim();
  if (!text || share <= 0) return;
  picture.save();
  picture.globalAlpha = share;
  picture.fillStyle = "#fff";
  picture.textAlign = align;
  picture.shadowColor = "rgba(0,0,0,.6)";
  picture.shadowBlur = 24;
  const room = canvas.width - 160;
  picture.font = `700 ${size}px ${labelFont}`;
  const fits = Math.min(1, room / picture.measureText(text).width);
  picture.font = `700 ${size * fits}px ${labelFont}`;
  picture.fillText(text, x, y);
  picture.font = `500 ${size * 0.42}px ${labelFont}`;
  picture.globalAlpha = share * 0.8;
  picture.fillText("Played in the air with Unstruck", x, y + size * 0.72);
  picture.restore();
}

function draw() {
  const { layout, start, length } = clip;
  const { from, to, corner, title, fade } = layout;
  const at = player.currentTime - start;
  picture.fillStyle = "#000";
  picture.fillRect(0, 0, canvas.width, canvas.height);
  if (to.width < canvas.width || to.height < canvas.height) {
    // The same picture, tiny and stretched, is a soft light behind the film. It costs next to nothing.
    const small = glow.getContext("2d");
    small.drawImage(player, from.x, from.y, from.width, from.height, 0, 0, glow.width, glow.height);
    picture.imageSmoothingQuality = "high";
    picture.globalAlpha = 0.38;
    picture.drawImage(glow, 0, 0, canvas.width, canvas.height);
    picture.globalAlpha = 1;
  }
  if (fade) {
    if (cut.width !== to.width || cut.height !== Math.round(to.height)) Object.assign(cut, { width: to.width, height: Math.round(to.height) });
    const paint = cut.getContext("2d");
    paint.globalCompositeOperation = "copy";
    paint.drawImage(player, from.x, from.y, from.width, from.height, 0, 0, cut.width, cut.height);
    paint.globalCompositeOperation = "destination-in";
    const edge = paint.createLinearGradient(0, 0, 0, cut.height);
    [[0, 0], [fade / cut.height, 1], [1 - fade / cut.height, 1], [1, 0]].forEach(([place, solid]) => edge.addColorStop(place, `rgba(0,0,0,${solid})`));
    paint.fillStyle = edge;
    paint.fillRect(0, 0, cut.width, cut.height);
    picture.drawImage(cut, to.x, to.y);
  } else picture.drawImage(player, to.x, to.y, to.width, to.height);
  if (corner) {
    picture.save();
    picture.beginPath();
    picture.roundRect(corner.to.x, corner.to.y, corner.to.width, corner.to.height, 30);
    picture.clip();
    picture.drawImage(player, corner.from.x, corner.from.y, corner.from.width, corner.from.height, corner.to.x, corner.to.y, corner.to.width, corner.to.height);
    picture.restore();
  }
  // In a tall video the title has its own place and stays. In a wide one it lies over the film, so it leaves.
  drawTitle(title, fade || player.paused && !saving ? 1 : Math.min(1, (4 - at) / 0.6));
  const left = length - at;
  if (saving && left < 0.5) {
    picture.fillStyle = `rgba(0,0,0,${Math.min(1, 1 - left / 0.5)})`;
    picture.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function drawStrip() {
  const paint = strip.getContext("2d");
  const { width, height } = strip;
  paint.clearRect(0, 0, width, height);
  const step = width / clip.peaks.length;
  clip.peaks.forEach((peak, index) => {
    const at = (index + 0.5) / clip.peaks.length * clip.seconds;
    paint.fillStyle = at >= clip.start && at <= end() ? "#fff" : "rgba(255,255,255,.3)";
    const tall = Math.max(4, peak * height * 0.8);
    paint.fillRect(index * step + step * 0.2, (height - tall) / 2, step * 0.6, tall);
  });
  range.textContent = `${clock(clip.start)} to ${clock(end())}`;
}

const seek = (at) => new Promise((resolve) => {
  if (Math.abs(player.currentTime - at) < 0.01 && !player.seeking) { resolve(); return; }
  player.addEventListener("seeked", resolve, { once: true });
  player.currentTime = at;
});

async function pause() {
  player.pause();
  playButton.textContent = "Play";
  await seek(clip.start);
}

function follow() {
  // A film that has ended counts as paused too, but it still has to be finished.
  if (!clip || player.paused && !player.ended) return;
  const left = end() - player.currentTime;
  if (saving) {
    // Sound that is cut off anywhere clicks. It comes and goes softly instead.
    sound.level.gain.setTargetAtTime(Math.max(0, Math.min(1, (player.currentTime - clip.start) / 0.15 + 0.05, left / 0.6)), sound.audio.currentTime, 0.02);
    saveButton.textContent = `Saving, ${Math.max(0, Math.ceil(left))} s left`;
  }
  if (left <= 0.02 || player.ended) {
    if (saving) saving.finish(true);
    else pause();
    return;
  }
  draw();
  requestAnimationFrame(follow);
}

async function openSound() {
  if (!sound) {
    const audio = new AudioContext({ sampleRate: 48000 });
    const level = new GainNode(audio);
    const tap = audio.createMediaStreamDestination();
    audio.createMediaElementSource(player).connect(level);
    level.connect(audio.destination);
    level.connect(tap);
    sound = { audio, level, tap };
  }
  await sound.audio.resume();
  sound.level.gain.cancelScheduledValues(0);
  sound.level.gain.value = 1;
}

async function togglePlay() {
  if (!player.paused) { await pause(); return; }
  await openSound();
  await seek(clip.start);
  await player.play();
  playButton.textContent = "Stop";
  follow();
}

function setPart(start, length = clip.length) {
  note.textContent = "";
  clip.length = length;
  clip.start = Math.max(0, Math.min(clip.seconds - length, start));
  slider.max = String(Math.max(0, clip.seconds - length));
  slider.value = String(clip.start);
  slider.disabled = length >= clip.seconds - 0.05;
  slider.style.setProperty("--share", Math.min(1, length / clip.seconds));
  slider.setAttribute("aria-valuetext", `From ${clock(clip.start)} to ${clock(end())}`);
  lengthRow.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", String(Number(button.value) === length)));
  drawStrip();
  pause();
}

function setShape(shape) {
  note.textContent = "";
  clip.shape = shape;
  clip.layout = clipLayout(shape, { width: player.videoWidth, height: player.videoHeight }, clip.entry);
  Object.assign(canvas, { width: clip.layout.width, height: clip.layout.height });
  shapeButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.clipShape === shape)));
  draw();
}

const lock = (on) => dialog.querySelectorAll("button:not(#clip-close), input").forEach((control) => { control.disabled = on || control === slider && clip && clip.length >= clip.seconds - 0.05; });

async function save() {
  const now = clip;
  note.textContent = "The video plays once while it is saved. Keep this window open.";
  lock(true);
  await openSound();
  await pause();
  // The font must be there before the first picture, or the title jumps.
  await document.fonts.load(`700 80px ${labelFont}`).catch(() => {});
  if (clip !== now) return;
  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...sound.tap.stream.getAudioTracks()]);
  const pieces = [];
  const recorder = new MediaRecorder(stream, { mimeType: kind.type, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192000 });
  recorder.ondataavailable = ({ data }) => { if (data.size) pieces.push(data); };
  let done;
  const finished = new Promise((resolve) => { done = resolve; });
  // finish(true) at the end of the part, finish(false) when it is called off.
  saving = { recorder, finish: (complete) => { player.pause(); done(complete); } };
  recorder.onerror = ({ error }) => { console.error("The short video stopped", error); done(false); };
  player.onerror = () => done(false);
  let complete = false;
  try {
    sound.level.gain.value = 0;
    draw();
    recorder.start();
    await player.play();
    follow();
    complete = await finished;
    if (recorder.state !== "inactive") await new Promise((resolve) => { recorder.onstop = resolve; recorder.stop(); });
  } catch (error) { console.error("Could not make the short video", error); }
  stream.getVideoTracks().forEach((track) => track.stop());
  player.onerror = null;
  saving = null;
  if (clip !== now) return;
  sound.level.gain.cancelScheduledValues(0);
  sound.level.gain.value = 1;
  lock(false);
  saveButton.textContent = "Save video";
  await pause();
  if (!complete || !pieces.length) { note.textContent = "That did not work. Your film is safe. Please try again."; return; }
  const mp4 = kind.type.includes("mp4");
  const file = await ordinary(new Blob(pieces, { type: kind.type.split(";")[0] }));
  const name = `${fileName(words.value.trim() || now.entry.name)} ${now.shape === "tall" ? "tall" : "wide"}.${mp4 ? "mp4" : "webm"}`;
  hand(file, name);
  note.textContent = `Saved to your downloads as “${name}”. ${kind.anywhere ? "Upload it to Instagram or YouTube yourself; Unstruck posts nothing." : "YouTube takes this file. Instagram may refuse it, because this browser cannot write AAC sound. Chrome on a Mac or Windows computer can."}`;
}

export async function openClip(entry) {
  if (!kind) throw new Error("This browser cannot write videos");
  const file = await recordingFile(entry.id);
  if (!file) throw new Error("The file of this recording is missing");
  clip = null;
  dialog.showModal();
  stopLaunchPreview();
  lock(true);
  note.textContent = "Opening your film…";
  words.value = entry.name.split(",")[0];
  saveButton.textContent = "Save video";
  playButton.textContent = "Play";
  try {
    await loadFilm(player, URL.createObjectURL(file));
    if (!dialog.open) return;
    const seconds = Number.isFinite(player.duration) ? player.duration : entry.seconds;
    const made = { entry, seconds, peaks: Array(120).fill(0.12), start: 0, length: 0, shape: "tall" };
    // The sound of a very long film would fill the memory only to draw a waveform.
    if (seconds < 900) {
      try {
        const heard = await decode(file);
        made.peaks = peaksOf([...Array(heard.numberOfChannels).keys()].map((side) => heard.getChannelData(side)), Math.max(60, Math.min(400, Math.round(seconds * 2))));
      } catch (error) { console.warn("No waveform for this film", error); }
    }
    if (!dialog.open) return;
    clip = made;
    const choices = lengthsFor(seconds);
    lengthRow.replaceChildren(...choices.map((length, index) => {
      const button = Object.assign(document.createElement("button"), { type: "button", value: String(length), textContent: index < choices.length - 1 ? `${length} s` : length < seconds ? "3 min" : "All" });
      button.addEventListener("click", () => setPart(livelyStart(clip.peaks, seconds, length), length));
      return button;
    }));
    setShape("tall");
    const length = choices.includes(30) ? 30 : choices.at(-1);
    setPart(livelyStart(made.peaks, seconds, length), length);
    lock(false);
    note.textContent = length < seconds ? "Unstruck picked the liveliest part. Drag to choose another one." : "";
    saveButton.focus({ preventScroll: true });
  } catch (error) {
    console.error("Could not open the film", error);
    note.textContent = "This film could not be opened. You can still download it.";
  }
}

function closeClip() {
  saving?.finish(false);
  clip = null;
  player.pause();
  if (player.src) URL.revokeObjectURL(player.src);
  player.onerror = null;
  player.removeAttribute("src");
  player.load();
  sound?.audio.suspend();
  startLaunchPreview();
}

export function connectClip() {
  shapeButtons.forEach((button) => button.addEventListener("click", () => setShape(button.dataset.clipShape)));
  slider.addEventListener("input", () => setPart(Number(slider.value)));
  // A paused film shows its new place, or new words, at once.
  player.addEventListener("seeked", () => { if (clip && player.paused) draw(); });
  words.addEventListener("input", () => { if (clip && player.paused) draw(); });
  playButton.addEventListener("click", () => togglePlay().catch((error) => console.error("Could not play", error)));
  saveButton.addEventListener("click", save);
  find("#clip-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", closeClip);
  // A hidden window gets no pictures. The film and the video wait together until it is back.
  document.addEventListener("visibilitychange", () => {
    if (!saving) return;
    if (document.hidden) { player.pause(); if (saving.recorder.state === "recording") saving.recorder.pause(); }
    else { if (saving.recorder.state === "paused") saving.recorder.resume(); player.play().then(follow).catch(() => saving?.finish(false)); }
  });
}
