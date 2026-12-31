// Where the camera picture sits on screen. Every hand and hologram coordinate is a page position,
// and every gesture distance goes through px(), so gestures feel the same on a laptop and at 4K.
import { playfield, video } from "./dom.js";

// Type for text drawn on a canvas, the same as --font in looks.css.
export const labelFont = '"Mona Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Urbanist, sans-serif';

export const view = { field: { left: 0, top: 0, width: 1280, height: 720 }, camera: { x: 0, y: 0, width: 1280, height: 720 } };

// Fits the whole camera picture into the playing area without cropping it, so hands stay visible up to its edges.
export function measureView() {
  const { left, top, width, height } = playfield.getBoundingClientRect();
  view.field = { left, top, width: Math.max(1, width), height: Math.max(1, height) };
  const ratio = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
  const cameraWidth = Math.max(1, Math.min(width - 8, (height - 8) * ratio));
  const cameraHeight = cameraWidth / ratio;
  view.camera = { x: left + (width - cameraWidth) / 2, y: top + (height - cameraHeight) / 2, width: cameraWidth, height: cameraHeight };
  for (const [name, value] of Object.entries({ x: view.camera.x - left, y: view.camera.y - top, w: cameraWidth, h: cameraHeight })) {
    playfield.style.setProperty(`--cam-${name}`, `${value}px`);
  }
}

// Gesture distances were tuned on a camera picture 1280 pixels wide.
export const px = (distance) => distance * view.camera.width / 1280;
export const cameraDiagonal = () => Math.hypot(view.camera.width, view.camera.height);

// Camera landmarks are 0-1 and unmirrored; the picture on screen is mirrored.
export function pointFromLandmark(landmark) {
  const { x, y, width, height } = view.camera;
  return { x: x + (1 - landmark.x) * width, y: y + landmark.y * height };
}

export function moveWithCamera(point, before) {
  const { x, y, width, height } = view.camera;
  return { x: x + (point.x - before.x) / before.width * width, y: y + (point.y - before.y) / before.height * height };
}
