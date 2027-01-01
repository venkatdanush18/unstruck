// Camera and microphone: opening them, choosing between cameras, and recovering when one goes away.
import { clearAlert, setAlert } from "./alerts.js";
import { cameraSelect, video } from "./dom.js";
import { readPreference, savePreference } from "./preferences.js";
import { state } from "./state.js";

const cameraKey = "resonance-camera";
const microphoneSettings = { echoCancellation: true, noiseSuppression: false, autoGainControl: true };

function cameraSettings(deviceId) {
  return { ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }), width: { ideal: 1280 }, height: { ideal: 720 },
    // More pictures a second also means each one is sharper, because the shutter is open for less time.
    frameRate: { ideal: 60, max: 60 } };
}

async function requestCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("This browser cannot open a camera here."), { name: "NotSupportedError" });
  const wanted = readPreference(cameraKey);
  let lastError;
  for (const deviceId of wanted ? [wanted, ""] : [""]) {
    try {
      return await navigator.mediaDevices.getUserMedia({ video: cameraSettings(deviceId) });
    } catch (error) { lastError = error; }
  }
  throw lastError;
}

async function useStream(stream) {
  const [track] = stream.getVideoTracks();
  state.cameraStream?.getVideoTracks().forEach((old) => {
    old.onended = null;
    old.stop();
  });
  state.cameraStream = stream;
  // This fires when a webcam is unplugged or another app takes it, not when Unstruck stops it.
  track.onended = () => {
    video.classList.remove("is-live");
    state.cameraLost = true;
    setAlert("camera", "The camera is gone. Plug it in again, or close the app that took it.", "Reconnect", reconnectCamera);
  };
  video.srcObject = stream;
  await video.play();
  video.classList.add("is-live");
  state.cameraLost = false;
  clearAlert("camera");
  await refreshCameraList();
}

export const openCamera = async () => useStream(await requestCamera());

// Really off: the camera light goes out.
export function closeCamera() {
  for (const stream of [state.cameraStream, state.microphoneStream]) stream?.getTracks().forEach((track) => { track.onended = null; track.stop(); });
  Object.assign(state, { cameraStream: null, microphoneStream: null, analyser: null, cameraLost: false });
  video.classList.remove("is-live");
  video.srcObject = null;
  clearAlert("camera");
}

export async function openMicrophone() {
  try { return await navigator.mediaDevices.getUserMedia({ audio: microphoneSettings, video: false }); }
  catch (error) {
    console.warn("No microphone, so claps are off", error);
    return null;
  }
}

export async function reconnectCamera() {
  try { await useStream(await requestCamera()); }
  catch (error) {
    console.warn("The camera could not be reopened", error);
    setAlert("camera", cameraProblem(error), "Try again", reconnectCamera);
  }
}

export async function chooseCamera(deviceId) {
  savePreference(cameraKey, deviceId);
  if (state.cameraStream) await reconnectCamera();
}

// A way to the next camera, or null when there is only one.
export async function otherCamera() {
  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === "videoinput" && device.deviceId);
  if (cameras.length < 2) return null;
  const now = cameras.findIndex((camera) => camera.deviceId === state.cameraStream?.getVideoTracks()[0]?.getSettings().deviceId);
  return () => chooseCamera(cameras[(now + 1) % cameras.length].deviceId);
}

export async function refreshCameraList() {
  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === "videoinput");
  cameraSelect.replaceChildren(new Option("Default camera", ""), ...cameras.map((camera, index) => new Option(camera.label || `Camera ${index + 1}`, camera.deviceId)));
  const wanted = readPreference(cameraKey);
  if (cameras.some((camera) => camera.deviceId === wanted)) cameraSelect.value = wanted;
}

export function watchDevices() {
  navigator.mediaDevices?.addEventListener?.("devicechange", () => {
    if (state.cameraLost) reconnectCamera();
    else if (state.cameraStream) refreshCameraList().catch(() => {});
  });
}

export function cameraProblem(error) {
  const messages = {
    NotAllowedError: location.protocol === "app:" ? "The camera is blocked. Allow Unstruck in your computer’s privacy settings for the camera, then open Unstruck again." : "The camera is blocked. Click the camera icon in the address bar and choose Allow. Still blocked? Allow it in your computer’s privacy settings too.",
    NotFoundError: "No camera found. Plug one in, then try again.",
    NotReadableError: "Another app is using the camera. Close it, for example a video call, then try again.",
    NotSupportedError: "This page cannot open a camera. Start Unstruck with its launcher, in Chrome or Edge.",
  };
  return messages[error?.name] || messages[{ SecurityError: "NotAllowedError", DevicesNotFoundError: "NotFoundError", OverconstrainedError: "NotFoundError", AbortError: "NotReadableError" }[error?.name]] || "The camera could not be opened. Check that it is connected, then try again.";
}
