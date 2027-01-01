// Applause and confetti at the end of a performance or a song. One switch under More turns both off.
import { clapSamples } from "./applause.js";
import { shown } from "./colors.js";
import { readPreference, savePreference } from "./preferences.js";
import { state } from "./state.js";

const key = "unstruck-applause";
const button = document.querySelector("#applause-button");
export const confettiCanvas = document.querySelector("#confetti");
const paint = confettiCanvas.getContext("2d");
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
let wanted = readPreference(key, "1") !== "0";
let crowds = null;
let playing = null;
let pieces = [];
let last = 0;

export const confettiFlying = () => pieces.length > 0;

function clap(size) {
  const audio = state.audioContext;
  if (!audio || audio.state !== "running") return;
  crowds ??= {};
  crowds[size] ??= (() => {
    const [left, right] = clapSamples(audio.sampleRate, size === "crowd" ? { people: 46, seconds: 5.2 } : { people: 9, seconds: 2.8 });
    const buffer = audio.createBuffer(2, left.length, audio.sampleRate);
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    return buffer;
  })();
  const source = audio.createBufferSource();
  const level = audio.createGain();
  level.gain.value = size === "crowd" ? 0.8 : 0.5;
  source.buffer = crowds[size];
  source.connect(level).connect(state.masterGain);
  // Stopping every sound also mutes the room for a moment, so the crowd starts right after it.
  source.start(audio.currentTime + 0.35);
  playing = { source, level };
  source.onended = () => { if (playing?.source === source) playing = null; };
}

function throwConfetti(count) {
  const [width, height] = [window.innerWidth, window.innerHeight];
  const scale = Math.min(window.devicePixelRatio || 1, 1.5);
  Object.assign(confettiCanvas, { width: Math.round(width * scale), height: Math.round(height * scale) });
  paint.setTransform(scale, 0, 0, scale, 0, 0);
  const colors = [shown.body, shown.glow, shown.white, shown.glow, "#FFFFFF"];
  const running = pieces.length > 0;
  for (let index = 0; index < count; index += 1) {
    const fromLeft = index % 2 === 0;
    const angle = (fromLeft ? -1 : -2.14) + (Math.random() - 0.5) * 0.75;
    const speed = height * (0.95 + Math.random() * 0.95);
    pieces.push({
      x: fromLeft ? -10 : width + 10, y: height * 0.82, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      long: 9 + Math.random() * 9, wide: 5 + Math.random() * 5, turn: Math.random() * 6.3, spin: (Math.random() - 0.5) * 9, flip: Math.random() * 6.3, tumble: 5 + Math.random() * 9,
      color: colors[index % colors.length], wait: Math.random() * 0.35,
    });
  }
  if (running) return;
  confettiCanvas.hidden = false;
  last = performance.now();
  requestAnimationFrame(fall);
}

function fall(now) {
  const step = Math.min(0.05, (now - last) / 1000);
  last = now;
  const [width, height] = [window.innerWidth, window.innerHeight];
  paint.clearRect(0, 0, width, height);
  for (const piece of pieces) {
    if ((piece.wait -= step) > 0) continue;
    // Paper is fast at first, then the air holds it and it flutters down.
    const drag = Math.exp(-1.7 * step);
    piece.vx = piece.vx * drag + Math.sin(piece.flip * 0.5) * 60 * step;
    piece.vy = piece.vy * drag + height * 0.42 * step;
    piece.x += piece.vx * step;
    piece.y += piece.vy * step;
    piece.turn += piece.spin * step;
    piece.flip += piece.tumble * step;
    const face = Math.cos(piece.flip);
    paint.save();
    paint.translate(piece.x, piece.y);
    paint.rotate(piece.turn);
    paint.scale(1, Math.max(0.08, Math.abs(face)));
    paint.globalAlpha = 0.72 + 0.28 * Math.abs(face);
    paint.fillStyle = piece.color;
    paint.fillRect(-piece.long / 2, -piece.wide / 2, piece.long, piece.wide);
    paint.restore();
  }
  pieces = pieces.filter((piece) => piece.y < height + 30);
  if (pieces.length) requestAnimationFrame(fall);
  else { paint.clearRect(0, 0, width, height); confettiCanvas.hidden = true; }
}

// size: "crowd" after a performance or a great song, "few" after a decent one.
export function celebrate(size = "crowd") {
  if (!wanted) return;
  hush();
  clap(size);
  if (!calm.matches) throwConfetti(size === "crowd" ? 190 : 60);
}

// Nobody claps into the next song.
export function hush() {
  // The paper goes too, so it never falls over the first notes of the next song.
  pieces = [];
  if (!playing) return;
  const now = state.audioContext.currentTime;
  playing.level.gain.setTargetAtTime(0, now, 0.08);
  playing.source.stop(now + 0.5);
  playing = null;
}

export function connectCelebration() {
  const draw = () => button.setAttribute("aria-checked", String(wanted));
  button.addEventListener("click", () => {
    wanted = !wanted;
    savePreference(key, wanted ? "1" : "0");
    draw();
    if (wanted) celebrate("few");
    else hush();
  });
  draw();
}
