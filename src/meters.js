// The level meter and the loop position. They show the sound that really leaves the app.
import { levelMeter, loopProgress } from "./dom.js";
import { loopShare } from "./looper.js";
import { look } from "./looks.js";
import { moveLogo } from "./motion.js";
import { state } from "./state.js";

const screen = { canvas: levelMeter, context: levelMeter.getContext("2d") };
const watcher = new ResizeObserver((entries) => {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  for (const { target, contentRect } of entries) {
    target.width = Math.round(contentRect.width * scale);
    target.height = Math.round(contentRect.height * scale);
  }
});
watcher.observe(levelMeter);

const wave = new Float32Array(1024);
let peak = 0;
let level = 0;
let drawnAt = 0;

function drawLevel({ canvas, context }) {
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  const count = 24;
  const step = (width - height * 0.4) / count;
  for (let index = 0; index < count; index += 1) {
    const share = (index + 1) / count;
    const lit = share <= level || Math.abs(share - peak) < 0.5 / count;
    context.fillStyle = !lit ? look.off : share > 0.94 ? look.hot : share > 0.7 ? look.high : look.low;
    context.fillRect(height * 0.2 + index * step, height * 0.25, step * 0.68, height * 0.5);
  }
}

export function drawMeters(now) {
  if (!state.outputMeter || now - drawnAt < 30) return;
  drawnAt = now;
  state.outputMeter.getFloatTimeDomainData(wave);
  let loudest = 0;
  for (const sample of wave) loudest = Math.max(loudest, Math.abs(sample));
  // From -48 dB to full level.
  const share = Math.max(0, Math.min(1, 1 + 20 * Math.log10(loudest + 1e-6) / 48));
  level = Math.max(share, level - 0.05);
  moveLogo(level, now);
  peak = Math.max(share, peak - 0.012);
  if (levelMeter.width) drawLevel(screen);
  loopProgress.style.transform = `scaleX(${loopShare().toFixed(3)})`;
  state.instrumentHologram?.setWave(wave);
}
