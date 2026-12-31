// The swatches that choose the hologram color, on the launch screen and under More.
import { findColor, hologramColors, onColor, showColor, shown } from "./colors.js";
import { readPreference, savePreference } from "./preferences.js";

const pickers = [...document.querySelectorAll("[data-color-picker]")];
const glowSlider = document.querySelector("#glow-slider");

function choose(id) {
  savePreference("unstruck-hologram-color", id);
  showColor(id);
}

export function connectColors() {
  for (const picker of pickers) {
    const swatches = hologramColors.map(({ id, label, body, glow }) => {
      const swatch = Object.assign(document.createElement("button"), { type: "button", className: "swatch", title: label });
      swatch.dataset.color = id;
      swatch.setAttribute("aria-label", label);
      swatch.style.setProperty("--swatch", `radial-gradient(circle at 34% 28%, #fff, ${glow} 30%, ${body} 74%)`);
      swatch.addEventListener("click", () => choose(id));
      return swatch;
    });
    const own = Object.assign(document.createElement("label"), { className: "swatch swatch-own", title: "Any color" });
    const input = Object.assign(document.createElement("input"), { type: "color", value: "#1e6bff" });
    input.setAttribute("aria-label", "Any color");
    input.addEventListener("input", () => choose(input.value.toUpperCase()));
    own.append(input);
    picker.append(...swatches, own);
  }
  glowSlider.addEventListener("input", () => {
    savePreference("unstruck-hologram-glow", glowSlider.value);
    showColor(shown.id, glowSlider.value);
  });
  showColor(findColor(readPreference("unstruck-hologram-color", "ice")).id, readPreference("unstruck-hologram-glow", "1") || 1);
  glowSlider.value = String(shown.glowLevel);
  onColor(({ id, body }) => {
    const known = hologramColors.some((color) => color.id === id);
    for (const swatch of document.querySelectorAll(".swatch")) {
      const selected = swatch.dataset.color ? swatch.dataset.color === id : !known;
      swatch.classList.toggle("is-selected", selected);
      if (swatch.dataset.color) swatch.setAttribute("aria-pressed", String(selected));
      else if (!known) swatch.querySelector("input").value = body.toLowerCase();
    }
  });
}
