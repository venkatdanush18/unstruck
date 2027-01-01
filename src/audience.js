// The picture for other people: the player and the hologram, without any controls. It fills a second window for a projector or OBS,
// and the same picture with the sound can be filmed.
import { bandCanvas, inBand } from "./band/band.js";
import { guitarCanvas, video } from "./dom.js";
import { readPreference, savePreference } from "./preferences.js";
import { confettiCanvas, confettiFlying } from "./celebrate.js";
import { cleanName } from "./recording-format.js";
import { saveRecording } from "./recordings-store.js";
import { state } from "./state.js";
import { newId, takeName } from "./take.js";
import { showHint } from "./ui.js";
import { useVoice } from "./voice.js";
import { view } from "./view.js";

const program = document.createElement("canvas");
const picture = program.getContext("2d", { alpha: false });
let screen = null;
let film = null;
let filmedAt = -Infinity;
let changed = () => {};
let showPlayer = readPreference("unstruck-audience-camera", "1") !== "0";

export const onAudienceChange = (action) => { changed = action; };
export const audienceOpen = () => Boolean(screen && !screen.window.closed);
export const filming = () => Boolean(film);
export const playerShown = () => showPlayer;
export function setPlayerShown(on) {
  showPlayer = on;
  savePreference("unstruck-audience-camera", on ? "1" : "0");
  changed();
}

// Called right after the hologram is drawn, because a WebGL picture is only there until the next frame. extra: one more layer, such as Air Strings.
export function showAudience(extra = null) {
  // A film has 30 pictures a second, so on its own it needs only every second one drawn. That halves what filming costs the player.
  if (!screen && film) {
    const now = performance.now();
    if (now - filmedAt < 28) return;
    filmedAt = now;
  }
  if (screen?.window.closed) { screen = null; changed(); }
  if (!screen && !film) return;
  const { camera, field } = view;
  const height = Math.round(1600 * camera.height / camera.width / 2) * 2;
  // A film cannot change its size halfway.
  if (!film && (program.width !== 1600 || program.height !== height)) Object.assign(program, { width: 1600, height });
  const { width } = program;
  picture.globalCompositeOperation = "source-over";
  picture.fillStyle = "#000";
  picture.fillRect(0, 0, width, program.height);
  const band = inBand();
  if (band && bandCanvas.width) {
    const scale = bandCanvas.width / field.width;
    picture.drawImage(bandCanvas, (camera.x - field.left) * scale, (camera.y - field.top) * scale, camera.width * scale, camera.height * scale, 0, 0, width, program.height);
  }
  if (!band && showPlayer && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    picture.save();
    picture.filter = state.activeMode === "air-strings" ? "grayscale(1) brightness(.88)" : "grayscale(1) brightness(.6) contrast(1.05)";
    picture.translate(width, 0);
    picture.scale(-1, 1);
    picture.drawImage(video, 0, 0, width, program.height);
    picture.restore();
  }
  for (const layer of [guitarCanvas, extra]) {
    if (!layer?.width) continue;
    const scale = layer.width / field.width;
    picture.drawImage(layer, (camera.x - field.left) * scale, (camera.y - field.top) * scale, camera.width * scale, camera.height * scale, 0, 0, width, program.height);
  }
  if (band && showPlayer && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    // The player small in the corner, as on the player's own screen.
    const [wide, tall, edge] = [width * 0.17, program.height * 0.17, width * 0.02];
    const top = program.height - tall - edge;
    picture.save();
    picture.beginPath();
    picture.roundRect(edge, top, wide, tall, 22);
    picture.clip();
    picture.filter = "grayscale(1)";
    picture.translate(edge + wide, top);
    picture.scale(-1, 1);
    picture.drawImage(video, 0, 0, wide, tall);
    picture.restore();
  }
  if (confettiFlying()) picture.drawImage(confettiCanvas, 0, 0, width, program.height);
  if (!screen) return;
  const { canvas, context } = screen;
  if (canvas.width !== program.width || canvas.height !== program.height) Object.assign(canvas, { width: program.width, height: program.height });
  context.drawImage(program, 0, 0);
}

export function toggleAudience() {
  if (audienceOpen()) {
    screen.window.close();
    screen = null;
    changed();
    return;
  }
  const opened = window.open("", "unstruck-audience", "popup,width=1120,height=630");
  if (!opened) { showHint("THE BROWSER BLOCKED THE WINDOW · ALLOW POP-UPS IN THE ADDRESS BAR", "!", 4000); return; }
  const page = opened.document;
  page.title = "Unstruck audience screen";
  const canvas = page.createElement("canvas");
  const note = page.createElement("p");
  note.textContent = "Drag this window to the projector, then click it to fill the screen.";
  page.body.replaceChildren(canvas, note);
  Object.assign(page.body.style, { margin: "0", height: "100vh", background: "#000", display: "grid", placeItems: "center", overflow: "hidden" });
  Object.assign(canvas.style, { gridArea: "1 / 1", width: "100vw", height: "100vh", objectFit: "contain" });
  Object.assign(note.style, { gridArea: "1 / 1", alignSelf: "end", margin: "0 0 28px", padding: "10px 20px", borderRadius: "22px", background: "rgba(0,0,0,.7)", color: "#fff", font: "500 16px 'Mona Sans', -apple-system, 'Segoe UI', sans-serif" });
  page.body.addEventListener("click", () => {
    note.remove();
    page.body.style.cursor = "none";
    if (page.fullscreenElement) page.exitFullscreen();
    else page.documentElement.requestFullscreen().catch(() => {});
  });
  screen = { window: opened, canvas, context: canvas.getContext("2d", { alpha: false }) };
  changed();
}

export function toggleFilm() {
  if (film) { film.stop(); return; }
  const type = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.640028,opus", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((name) => window.MediaRecorder?.isTypeSupported(name));
  if (!type || !state.recordingTap) { showHint("THIS BROWSER CANNOT FILM · USE CHROME OR EDGE", "!", 2600); return; }
  if (!program.height || program.width !== 1600) Object.assign(program, { width: 1600, height: Math.round(1600 * view.camera.height / view.camera.width / 2) * 2 });
  const stream = new MediaStream([...program.captureStream(30).getVideoTracks(), ...state.recordingTap.stream.getAudioTracks()]);
  const pieces = [];
  const quiet = useVoice();
  const [startedAt, name, voice, band] = [Date.now(), takeName(), state.activeMode, inBand() && showPlayer];
  film = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9e6 });
  film.ondataavailable = ({ data }) => { if (data.size) pieces.push(data); };
  film.onstop = () => {
    stream.getVideoTracks().forEach((track) => track.stop());
    film = null;
    quiet();
    changed();
    if (!pieces.length) return;
    const file = new Blob(pieces, { type: type.split(";")[0] });
    const poster = document.createElement("canvas");
    Object.assign(poster, { width: 320, height: Math.round(320 * program.height / program.width) }).getContext("2d").drawImage(still, 0, 0, poster.width, poster.height);
    const entry = { id: newId(), kind: "video", name: cleanName(name, "Video"), voice, band, at: startedAt, seconds: (Date.now() - startedAt) / 1000, size: file.size, poster: poster.toDataURL("image/jpeg", 0.8) };
    saveRecording(entry, file).then(() => {
      showHint("VIDEO SAVED · MAKE A SHORT ONE UNDER RECORDINGS", "✓", 3200);
      document.dispatchEvent(new CustomEvent("recording-saved", { detail: entry }));
    }).catch((error) => {
      // A long video can be too big for the browser's storage. It is never thrown away: it goes to the downloads instead.
      console.warn("The video did not fit in the browser", error);
      const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: `unstruck-video.${type.includes("mp4") ? "mp4" : "webm"}` });
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      showHint("NO ROOM IN THE APP · VIDEO SAVED TO YOUR DOWNLOADS", "!", 4200);
    });
  };
  film.onerror = () => { film?.stop(); showHint("FILMING STOPPED BY THE BROWSER", "!", 2600); };
  // A picture from early in the film stands for it in the list, not the empty stage at the end.
  const still = document.createElement("canvas");
  const keepStill = () => Object.assign(still, { width: 640, height: Math.round(640 * program.height / program.width) }).getContext("2d").drawImage(program, 0, 0, still.width, still.height);
  keepStill();
  window.setTimeout(() => { if (film) keepStill(); }, 1500);
  film.start(1000);
  changed();
  showHint("FILMING · PRESS V OR THE CAMERA TO STOP", "●", 2200);
}
