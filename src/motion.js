// Movement that CSS alone cannot do. The springs and timings are in motion.css.
import { guitarNoteCopy, launchScreen, launchVoice } from "./dom.js";

const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
const chosen = ".is-selected, .is-shown, [aria-pressed='true']";
const lively = "cubic-bezier(.2, 1.6, .4, 1)";

// One white marker slides between the buttons of a group, instead of each button switching its own background.
function addGlider(group) {
  const glider = Object.assign(document.createElement("span"), { className: "glider is-still" });
  glider.setAttribute("aria-hidden", "true");
  group.classList.add("has-glider");
  group.prepend(glider);
  let shown = false;
  const place = (slide) => {
    const target = [...group.children].find((child) => child !== glider && child.matches(chosen) && child.offsetWidth);
    glider.classList.toggle("is-placed", Boolean(target));
    if (!target) { shown = false; return; }
    // The first time, and after a new layout, it is simply there.
    glider.classList.toggle("is-still", !slide || !shown);
    shown = true;
    Object.assign(glider.style, {
      translate: `${target.offsetLeft}px ${target.offsetTop}px`, width: `${target.offsetWidth}px`, height: `${target.offsetHeight}px`,
      borderRadius: getComputedStyle(target).borderRadius,
    });
  };
  new MutationObserver(() => place(true)).observe(group, { attributes: true, attributeFilter: ["class", "aria-pressed"], subtree: true });
  new ResizeObserver(() => place(false)).observe(group);
}

// A big word, one letter at a time.
export function spell(element, word) {
  if (element.textContent === word && element.firstElementChild) return;
  element.setAttribute("aria-label", word);
  element.classList.add("letters");
  element.replaceChildren(...[...word].map((letter, index) => {
    const span = Object.assign(document.createElement("span"), { textContent: letter });
    span.setAttribute("aria-hidden", "true");
    span.style.setProperty("--at", index);
    return span;
  }));
}

// Like a string: pulled aside, then swinging back in smaller and smaller moves.
const swing = [0, -1, 0.72, -0.46, 0.28, -0.15, 0.07, 0].map((share) => ({ transform: `translateY(${(share * 0.16).toFixed(3)}em) scaleY(${(1 + Math.abs(share) * 0.09).toFixed(3)})` }));

function pluckLetter({ target }) {
  if (target === launchVoice || calm.matches || target.dataset.ringing) return;
  target.dataset.ringing = "1";
  target.animate(swing, { duration: 720, easing: "ease-out" }).finished.finally(() => { delete target.dataset.ringing; });
}

let entering = 0;

// The start screen's lists come in one after another when they open, not each time they are redrawn.
export function enterLists() {
  window.clearTimeout(entering);
  launchScreen.classList.remove("is-entering");
  void launchScreen.offsetWidth;
  launchScreen.classList.add("is-entering");
  entering = window.setTimeout(() => launchScreen.classList.remove("is-entering"), 1100);
}

// Runs a short movement each time the text of an element is written, also when it is the same note again.
function kick(element, frames, options) {
  let last = -Infinity;
  new MutationObserver(() => {
    const now = performance.now();
    if (calm.matches || now - last < 70) return;
    last = now;
    element.animate(frames, options);
  }).observe(element, { childList: true });
}

const logo = document.querySelector("#home-button .brand-mark");
let resting = true;

// The seven bars of the logo are a level meter. level is 0 to 1, about 30 times a second.
export function moveLogo(level, now) {
  const quiet = level < 0.05 || calm.matches || document.body.classList.contains("is-saving-power");
  if (quiet && resting) return;
  resting = quiet;
  for (let bar = 0; bar < 4; bar += 1) logo.style.setProperty(`--bar-${bar}`, quiet ? "1" : (1 - level * (0.34 + 0.3 * Math.sin(now * 0.011 + bar * 1.9))).toFixed(2));
}

export function connectMotion() {
  document.querySelectorAll(".mode-picker, .instrument-launch-grid, .voice-list, .learn-modes, .sound-list").forEach(addGlider);
  launchVoice.addEventListener("pointerover", pluckLetter);
  kick(guitarNoteCopy, [{ scale: 1.28 }, { scale: 1 }], { duration: 300, easing: lively });
  kick(document.querySelector("#learn-count"), [{ scale: 1.5, opacity: 0.2 }, { scale: 1, opacity: 0.82 }], { duration: 380, easing: "cubic-bezier(.2, .8, .2, 1)" });
}
