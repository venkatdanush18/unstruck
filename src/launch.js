// The launch screen: a live hologram of whichever instrument the player is looking at.
import { launchCanvas, launchHow, launchInstrumentButtons, launchVoice } from "./dom.js";
import { instrumentInstructions, voiceNames } from "./state.js";

let preview = null;
let stopped = false;
let shown = "guitar";

// The instrument that the Play button starts.
export const launchInstrument = () => shown;

export function showLaunchInstrument(voice) {
  shown = voice;
  launchInstrumentButtons.forEach((button) => button.classList.toggle("is-shown", button.dataset.launchInstrument === voice));
  launchVoice.textContent = voiceNames[voice][0] + voiceNames[voice].slice(1).toLowerCase();
  launchHow.textContent = instrumentInstructions[voice];
  preview?.showcase(voice);
}

export async function startLaunchPreview() {
  for (const button of launchInstrumentButtons) {
    for (const event of ["pointerenter", "focus"]) button.addEventListener(event, () => showLaunchInstrument(button.dataset.launchInstrument));
  }
  showLaunchInstrument("guitar");
  try {
    const { createInstrumentHologram } = await import("../instrument-renderer.js");
    if (stopped) return;
    preview = await createInstrumentHologram(launchCanvas);
    preview.showcase("guitar");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (now) => {
      if (stopped) return;
      preview.render(still ? 900 : now);
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  } catch (error) { console.warn("The launch preview needs WebGL", error); }
}

export function stopLaunchPreview() {
  stopped = true;
  preview?.dispose();
  preview = null;
}
