// The swatches that choose the hologram color, on the launch screen and under More.
import { findColor, hologramColors, onColor, showColor, shown } from "./colors.js";
import { readPreference, savePreference } from "./preferences.js";

const pickers = [...document.querySelectorAll("[data-color-picker]")];
// Each color is a drawn picture, not a background: browsers and extensions that darken pages paint over backgrounds,
// and then all colors look the same. The ring around the chosen one is drawn too.
const side = 84;
function paint(swatch, selected) {
  const canvas = swatch.querySelector("canvas");
  const pen = canvas.getContext("2d");
  const { body, glow } = swatch.look ?? {};
  const middle = side / 2;
  const radius = side / 3;
  let light;
  if (body) {
    light = pen.createRadialGradient(middle - radius * 0.32, middle - radius * 0.44, 0, middle - radius * 0.32, middle - radius * 0.44, radius * 1.9);
    light.addColorStop(0, "#ffffff");
    light.addColorStop(0.3, glow);
    light.addColorStop(0.74, body);
  } else {
    light = pen.createConicGradient(-Math.PI / 2, middle, middle);
    ["#ff5b5b", "#ffd05b", "#6dff7c", "#5bd8ff", "#8b6bff", "#ff5bd0", "#ff5b5b"].forEach((color, index) => light.addColorStop(index / 6, color));
  }
  pen.clearRect(0, 0, side, side);
  pen.fillStyle = light;
  pen.beginPath();
  pen.arc(middle, middle, radius, 0, Math.PI * 2);
  pen.fill();
  if (!selected) return;
  pen.strokeStyle = "#ffffff";
  pen.lineWidth = side / 15;
  pen.beginPath();
  pen.arc(middle, middle, radius + side / 9, 0, Math.PI * 2);
  pen.stroke();
}
const picture = () => Object.assign(document.createElement("canvas"), { width: side, height: side });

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
      swatch.look = { body, glow };
      swatch.append(picture());
      swatch.addEventListener("click", () => choose(id));
      return swatch;
    });
    const own = Object.assign(document.createElement("label"), { className: "swatch swatch-own", title: "Any color" });
    const input = Object.assign(document.createElement("input"), { type: "color", value: "#1e6bff" });
    input.setAttribute("aria-label", "Any color");
    input.addEventListener("input", () => choose(input.value.toUpperCase()));
    own.append(picture(), input);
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
      paint(swatch, selected);
      if (swatch.dataset.color) swatch.setAttribute("aria-pressed", String(selected));
      else if (!known) swatch.querySelector("input").value = body.toLowerCase();
    }
  });
}
