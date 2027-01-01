// A small mark where a hit missed: a cross, and a dotted line to the place it was meant for. Its length is how far off the player was.
import { context } from "./dom.js";
import { px } from "./view.js";
import { palette } from "../theme.js";

const lasts = 1100;
let marks = [];

export function showMiss(from, to, at) {
  if (!from || !to || Math.hypot(to.x - from.x, to.y - from.y) < px(12)) return;
  // One mark at a time for one hand's place, so a flurry of misses does not cover the instrument.
  marks = [...marks.filter((mark) => at - mark.at > 160), { from, to, at }].slice(-3);
}
export function clearMisses() { marks = []; }

export function drawMisses(now) {
  if (!marks.length) return;
  marks = marks.filter(({ at }) => now - at < lasts);
  for (const { from, to, at } of marks) {
    const age = Math.max(0, (now - at) / lasts);
    context.globalAlpha = Math.min(1, (1 - age) * 2);
    context.strokeStyle = palette.white;
    context.fillStyle = palette.white;
    context.lineWidth = px(3);
    const arm = px(8);
    context.beginPath();
    context.moveTo(from.x - arm, from.y - arm);
    context.lineTo(from.x + arm, from.y + arm);
    context.moveTo(from.x + arm, from.y - arm);
    context.lineTo(from.x - arm, from.y + arm);
    context.stroke();
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const step = px(13);
    for (let along = px(18); along < far - px(6); along += step) {
      context.beginPath();
      context.arc(from.x + (to.x - from.x) * along / far, from.y + (to.y - from.y) * along / far, px(2.2), 0, Math.PI * 2);
      context.fill();
    }
    context.beginPath();
    context.arc(to.x, to.y, px(8 + 6 * Math.min(1, age * 3)), 0, Math.PI * 2);
    context.stroke();
  }
  context.globalAlpha = 1;
}
