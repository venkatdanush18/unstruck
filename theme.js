// The one place Unstruck colors are defined. styles.css uses the same values (tests/theme.test.mjs checks that they match).
export const palette = {
  blue: "#1E6BFF",
  glow: "#5CB8FF",
  white: "#F5FAFF",
  background: "#05080F",
  record: "#FF4D5E",
  warning: "#FFB547",
};

// Every hologram must be 60% blue and 40% white, counted in lit pixels on black, within 5 points.
export const hologramRatio = { blue: 0.6, white: 0.4, tolerance: 0.05 };

// Sorts one pixel (0-255 channels) into the ratio's groups. Pixels darker than the threshold are not lit.
export function classifyPixel(red, green, blue) {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  if (max < 40) return "unlit";
  const saturation = (max - min) / max;
  if (saturation < 0.35) return "white";
  if (max !== blue) return "other";
  const hue = 240 + (60 * (red - green)) / (max - min);
  return hue >= 190 && hue <= 250 ? "blue" : "other";
}

// How large the white parts of each model are. These are the weights that hold the models at 60/40;
// change one, then run `npm run measure`.
export const whiteShare = {
  guitar: { binding: 0.045, head: 1 },
  metal: { binding: 0.045, head: 1 },
  bass: { binding: 0.045, head: 1 },
  synth: { panel: 0.92 },
  piano: { board: 0.95 },
  hand: { knuckle: 1, contour: 1, cuff: 0.14 },
};
