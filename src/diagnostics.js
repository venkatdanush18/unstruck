// Frame rate, tracking time and light level. The panel is optional; the low-light warning is always on.
import { clearAlert, setAlert } from "./alerts.js";
import { diagnosticsButton, diagnosticsPanel, video } from "./dom.js";
import { reconnectCamera } from "./devices.js";
import { lightSays, pictureIsBlack, placeSays } from "./problems.js";
import { keepPace } from "./smooth.js";
import { state } from "./state.js";

const probe = Object.assign(document.createElement("canvas"), { width: 32, height: 18 });
const probeContext = probe.getContext("2d", { willReadFrequently: true });
// The latest numbers, also used by the sound check.
export const health = { fps: 0, trackingFps: 0, trackingTime: 0, light: null, latency: 0 };
const totals = { frames: 0, tracked: 0, trackingTime: 0, since: 0 };
let darkSeconds = 0;

export function toggleDiagnostics() {
  diagnosticsPanel.hidden = !diagnosticsPanel.hidden;
  diagnosticsButton.setAttribute("aria-pressed", String(!diagnosticsPanel.hidden));
}

// Average brightness of the camera picture, 0-255.
export function readLight(picture = video) {
  if (picture.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
  probeContext.drawImage(picture, 0, 0, probe.width, probe.height);
  const { data } = probeContext.getImageData(0, 0, probe.width, probe.height);
  let sum = 0;
  for (let index = 0; index < data.length; index += 4) sum += data[index] * 0.2126 + data[index + 1] * 0.7152 + data[index + 2] * 0.0722;
  return sum / (data.length / 4);
}

// Says what the camera cannot see, before the player wonders why notes are missing. Only after two seconds, and one thing at a time.
let trouble = { what: null, seconds: 0 };
function watchFrame() {
  const says = state.fitting ? null : placeSays(state.trackedHands.filter(({ landmarks }) => landmarks));
  const what = says?.what ?? null;
  trouble = { what, seconds: what && what === trouble.what ? trouble.seconds + 1 : 0 };
  if (trouble.seconds >= 2) setAlert("frame", says.text);
  else if (!what) clearAlert("frame");
}

// A camera that another app has taken often keeps its light on and simply sends no new pictures.
let still = { time: -1, seconds: 0 };
function watchCamera(light) {
  const live = state.cameraStream && !state.cameraLost && !state.poweredOff && !document.hidden;
  still = { time: video.currentTime, seconds: live && video.currentTime === still.time ? still.seconds + 1 : 0 };
  if (still.seconds >= 3) setAlert("frozen", "The camera has stopped. Close other apps that use it.", "Reconnect", reconnectCamera);
  else if (!still.seconds) clearAlert("frozen");
  blackSeconds = live && light !== null && pictureIsBlack(light) ? blackSeconds + 1 : 0;
  if (blackSeconds >= 3) setAlert("black", "The picture is black. Open the camera’s cover.");
  else if (!blackSeconds) clearAlert("black");
}
let blackSeconds = 0;

// Nobody in the picture, right after an instrument has opened. Once hands have been seen, a break is just a break.
let unseen = 0;
let seenIn = null;
function watchForHands() {
  const place = `${state.activeMode}${state.atHome}`;
  if (state.trackedHands.length) seenIn = place;
  unseen = seenIn === place || !state.landmarker || state.poweredOff || state.academyMode || state.fitting ? 0 : unseen + 1;
  if (unseen >= 6) setAlert("nobody", "No hands in the picture. Hold them up in front of the camera.");
  else clearAlert("nobody");
}

export function measureTracking(milliseconds) {
  totals.tracked += 1;
  totals.trackingTime += milliseconds;
}

export function measureFrame(now) {
  totals.frames += 1;
  keepPace(now, health.trackingTime);
  if (!totals.since) totals.since = now;
  const elapsed = now - totals.since;
  if (elapsed < 1000) return;
  const fps = totals.frames * 1000 / elapsed;
  const trackingFps = totals.tracked * 1000 / elapsed;
  const trackingTime = totals.tracked ? totals.trackingTime / totals.tracked : 0;
  Object.assign(totals, { frames: 0, tracked: 0, trackingTime: 0, since: now });

  const light = readLight();
  darkSeconds = light !== null && light < 45 && !pictureIsBlack(light) ? darkSeconds + 1 : 0;
  if (darkSeconds >= 3) setAlert("light", lightSays(light).text);
  else if (darkSeconds === 0) clearAlert("light");

  watchFrame();
  watchCamera(light);
  watchForHands();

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
