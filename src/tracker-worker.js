// Finds hands and shoulders away from the page, so drawing never waits for tracking and tracking never waits for drawing.
// This is a classic worker because MediaPipe loads its engine with importScripts, which module workers do not have.
let models = null;
let playing = false;

import("./tracker-models.js").then(({ loadModels, warm }) => loadModels().then((loaded) => {
  models = loaded;
  postMessage({ ready: true });
  // The body only places the instrument, so the hands do not wait for it.
  setTimeout(() => { if (!playing) warm(loaded.body); }, 50);
})).then(null, (error) => postMessage({ failed: String(error?.message || error) }));

onmessage = ({ data: { image, at, body } }) => {
  const startedAt = performance.now();
  playing = true;
  try {
    const { landmarks, handedness } = models.hands.detectForVideo(image, at);
    // Hands go out at once. The body is only needed to place the instrument, so notes do not wait for it.
    postMessage({ at, hands: { landmarks, handedness }, took: performance.now() - startedAt });
  } catch (error) { postMessage({ at, error: String(error?.message || error) }); }
  if (body && models.body) {
    try { postMessage({ at, body: models.body.detectForVideo(image, at).landmarks?.[0] ?? null }); }
    catch (error) {
      models.body = null;
      postMessage({ at, bodyFailed: String(error?.message || error) });
    }
  }
  image.close();
  postMessage({ idle: true });
};
