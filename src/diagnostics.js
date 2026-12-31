// Frame rate, tracking time and light level. The panel is optional; the low-light warning is always on.
import { slowBand } from "./band/band.js";
import { clearAlert, setAlert } from "./alerts.js";
import { diagnosticsButton, diagnosticsPanel, video } from "./dom.js";
import { state } from "./state.js";

const probe = Object.assign(document.createElement("canvas"), { width: 32, height: 18 });
const probeContext = probe.getContext("2d", { willReadFrequently: true });
// The latest numbers, also used by the sound check.
export const health = { fps: 0, trackingFps: 0, trackingTime: 0, light: null, latency: 0 };
const totals = { frames: 0, tracked: 0, trackingTime: 0, since: 0 };
let slowSeconds = 0;
let darkSeconds = 0;

export function toggleDiagnostics() {
  diagnosticsPanel.hidden = !diagnosticsPanel.hidden;
  diagnosticsButton.setAttribute("aria-pressed", String(!diagnosticsPanel.hidden));
}

// Average brightness of the camera picture, 0-255.
function readLight() {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
  probeContext.drawImage(video, 0, 0, probe.width, probe.height);
  const { data } = probeContext.getImageData(0, 0, probe.width, probe.height);
  let sum = 0;
  for (let index = 0; index < data.length; index += 4) sum += data[index] * 0.2126 + data[index + 1] * 0.7152 + data[index + 2] * 0.0722;
  return sum / (data.length / 4);
}

// Says what the camera cannot see, before the player wonders why notes are missing. Only after two seconds, and one thing at a time.
const outside = ({ x, y }) => x < -0.01 || x > 1.01 || y < -0.01 || y > 1.01;
let trouble = { what: null, seconds: 0 };
function watchFrame() {
  const hands = state.trackedHands.filter(({ landmarks }) => landmarks);
  const what = hands.some(({ palmSpanNorm }) => palmSpanNorm < 0.036) ? "far"
    : hands.some(({ landmarks }) => [4, 8, 12, 16, 20].filter((tip) => outside(landmarks[tip])).length >= 2) ? "edge" : null;
  trouble = { what, seconds: what && what === trouble.what ? trouble.seconds + 1 : 0 };
  if (trouble.seconds >= 2) setAlert("frame", what === "far" ? "Come a little closer, so the camera can tell your fingers apart." : "Some fingers are outside the picture. Bring your hands closer to the middle.");
  else if (!what) clearAlert("frame");
}

export function measureTracking(milliseconds) {
  totals.tracked += 1;
  totals.trackingTime += milliseconds;
}

export function measureFrame(now) {
  totals.frames += 1;
  if (!totals.since) totals.since = now;
  const elapsed = now - totals.since;
  if (elapsed < 1000) return;
  const fps = totals.frames * 1000 / elapsed;
  const trackingFps = totals.tracked * 1000 / elapsed;
  const trackingTime = totals.tracked ? totals.trackingTime / totals.tracked : 0;
  Object.assign(totals, { frames: 0, tracked: 0, trackingTime: 0, since: now });

  const light = readLight();
  darkSeconds = light !== null && light < 45 ? darkSeconds + 1 : 0;
  if (darkSeconds >= 3) setAlert("light", "It is too dark to track hands well. Add light in front of you.");
  else if (darkSeconds === 0) clearAlert("light");

  watchFrame();

  // On a slow graphics chip, draw holograms with fewer pixels and drop the blur of the glass before letting the frame rate drop.
  slowSeconds = fps < 45 && !document.hidden && elapsed < 1500 ? slowSeconds + 1 : 0;
  if (slowSeconds >= 3) {
    slowSeconds = 0;
    state.instrumentHologram?.lowerResolution();
    slowBand();
    document.body.classList.add("is-saving-power");
  }

  const audio = state.audioContext;
  const latency = audio ? ((audio.baseLatency || 0) + (audio.outputLatency || 0)) * 1000 : null;
  Object.assign(health, { fps, trackingFps, trackingTime, light, latency });
  if (diagnosticsPanel.hidden) return;
  const rows = [
    ["Screen", `${fps.toFixed(0)} FPS`, fps < 50],
    ["Tracking", `${trackingFps.toFixed(0)} FPS`, trackingFps < 24],
    ["Tracking time", `${trackingTime.toFixed(0)} ms`, trackingTime > 33],
    ["Runs in", state.landmarker?.inWorker ? "own thread" : state.landmarker ? "page" : "off", false],
    ["Audio output", latency === null ? "off" : `${latency.toFixed(0)} ms`, latency > 60],
    ["Hand to sound", state.reaction === null ? "play a note" : `${(state.reaction + (latency ?? 0)).toFixed(0)} ms`, state.reaction !== null && state.reaction + (latency ?? 0) > 110],
    ["Light", light === null ? "no picture" : light < 45 ? "too dark" : light < 80 ? "dim" : "good", light === null || light < 80],
    ["Camera", video.videoWidth ? `${video.videoWidth}×${video.videoHeight}` : "off", false],
  ];
  diagnosticsPanel.replaceChildren(...rows.flatMap(([name, value, bad]) => {
    const term = Object.assign(document.createElement("dt"), { textContent: name });
    const detail = Object.assign(document.createElement("dd"), { textContent: value });
    detail.classList.toggle("is-bad", bad);
    return [term, detail];
  }));
}
