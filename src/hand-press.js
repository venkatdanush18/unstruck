// Pressing buttons without the mouse: hold a fingertip on a button for a second. A ring around the finger fills up while it counts.
// Nothing here runs while the player is playing, except for the one small ring in the corner.

import { createHold } from "./hold.js";

const ring = document.querySelector("#hand-ring");
const hold = createHold();
let buttons = [];
let boxes = [];
let measuredAt = -Infinity;
let held = null;

function mark(button, share) {
  if (held && held !== button) { held.classList.remove("is-held"); held.style.removeProperty("--hold"); }
  held = button;
  if (!button) return;
  button.classList.add("is-held");
  button.style.setProperty("--hold", share.toFixed(2));
}

const visible = (button) => !button.disabled && button.getClientRects().length > 0;

// targets: the buttons that can be pressed now. points: the fingertips, as places on the page. cursor: show the ring also when it is on no button.
export function pressByHand(targets, points, now, { cursor = true, margin = 10 } = {}) {
  if (targets.length !== buttons.length || targets.some((target, index) => target !== buttons[index])) {
    buttons = [...targets];
    measuredAt = -Infinity;
    hold.reset();
    mark(null);
  }
  if (!buttons.length) { ring.classList.remove("is-visible"); return; }
  // Asking the page where things are is slow, so not for every picture.
  if (now - measuredAt > 250) {
    measuredAt = now;
    boxes = buttons.map((button) => (visible(button) ? button.getBoundingClientRect() : null));
  }
  const under = ({ x, y }) => boxes.findIndex((box) => box && x > box.left - margin && x < box.right + margin && y > box.top - margin && y < box.bottom + margin);
  const found = points.map((point) => ({ point, at: under(point) }));
  const chosen = found.find(({ at }) => at >= 0) ?? found[0];
  const { id, share, pressed } = hold.step(chosen && chosen.at >= 0 ? chosen.at : null, now);
  mark(id === null || pressed ? null : buttons[id], share);
  const shows = chosen && (cursor || id !== null);
  ring.classList.toggle("is-visible", Boolean(shows));
  if (shows) {
    ring.style.translate = `${chosen.point.x.toFixed(1)}px ${chosen.point.y.toFixed(1)}px`;
    ring.style.setProperty("--hold", share.toFixed(2));
  }
  if (pressed) buttons[id].click();
}

export function stopPressing() { if (buttons.length || ring.classList.contains("is-visible")) pressByHand([], [], 0); }
