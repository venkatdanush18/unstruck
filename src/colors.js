// The color of the holograms. The interface stays black and white; this is the one color a player chooses.
// Pure values, tested in tests/colors.test.mjs. Listeners repaint whatever they drew with the old color.
import { palette } from "../theme.js";

// Every color is a body (the glass), a glow (lit edges, halos) and a white (the parts you touch), like the original blue.
export const hologramColors = [
  { id: "ice", label: "Ice blue", body: palette.blue, glow: palette.glow, white: palette.white },
  { id: "violet", label: "Violet", body: "#6A35FF", glow: "#A98BFF", white: "#F8F5FF" },
  { id: "rose", label: "Rose", body: "#FF1F78", glow: "#FF80B4", white: "#FFF5F9" },
  { id: "ember", label: "Ember", body: "#FF4A12", glow: "#FF9A5C", white: "#FFF8F3" },
  { id: "gold", label: "Gold", body: "#E89A00", glow: "#FFCF5C", white: "#FFFCF2" },
  { id: "emerald", label: "Emerald", body: "#00B864", glow: "#5CF0A8", white: "#F3FFF9" },
  { id: "pearl", label: "Pearl", body: "#7D8CA3", glow: "#D3DEEE", white: "#FFFFFF" },
];

export const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const hex = (values) => `#${values.map((value) => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
const mix = (from, to, share) => from.map((value, index) => value + (to[index] - value) * share);
export const isHex = (text) => /^#[0-9a-f]{6}$/i.test(text ?? "");

// Any color can be a hologram. Dark ones are lifted until they read as light, since light cannot be darker than the room.
export function customColor(chosen) {
  let body = channels(chosen);
  const strongest = Math.max(...body);
  body = strongest < 1 ? [125, 140, 163] : strongest < 190 ? body.map((value) => value * 190 / strongest) : body;
  return { id: chosen.toUpperCase(), label: "Your color", body: hex(body), glow: hex(mix(body, [255, 255, 255], 0.42)), white: hex(mix(body, [255, 255, 255], 0.95)) };
}

export const findColor = (id) => hologramColors.find((color) => color.id === id) ?? (isHex(id) ? customColor(id) : hologramColors[0]);

export const rgba = (color, alpha) => `rgba(${channels(color).join(",")},${alpha})`;

// What is shown now. glowLevel: how far the light spreads, 0 to 2.
export const shown = { ...hologramColors[0], glowLevel: 1 };
const listeners = new Set();
export function onColor(listener) {
  listeners.add(listener);
  listener(shown);
  return () => listeners.delete(listener);
}
export function showColor(id, glowLevel = shown.glowLevel) {
  Object.assign(shown, findColor(id), { glowLevel: Math.max(0, Math.min(2, Number(glowLevel))) });
  listeners.forEach((listener) => listener(shown));
}
