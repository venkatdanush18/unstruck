// Loads the MediaPipe hand and body models. Used by the tracking worker, and by the page itself if a worker cannot run them.

export const wasmUrl = new URL("../vendor/mediapipe/wasm", import.meta.url).href;
const handModel = new URL("../vendor/models/hand_landmarker.task", import.meta.url).href;
const bodyModel = new URL("../vendor/models/pose_landmarker_lite.task", import.meta.url).href;

async function create(Landmarker, fileset, options, name) {
  try {
    return await Landmarker.createFromOptions(fileset, options);
  } catch (gpuError) {
    console.warn(`GPU ${name} tracking unavailable, trying CPU`, gpuError);
    options.baseOptions.delegate = "CPU";
    return Landmarker.createFromOptions(fileset, options);
  }
}

// The first picture costs seconds, because the graphics driver builds every step of the model for it. An empty picture does that
// while the player still reads the start screen. Later it would freeze the instrument that has just opened.
export function warm(...models) {
  try {
    const empty = new OffscreenCanvas(640, 360);
    empty.getContext("2d").fillRect(0, 0, empty.width, empty.height);
    for (const model of models) for (const at of [1, 2]) model.detectForVideo(empty, at);
  } catch (error) { console.warn("The first picture will take longer", error); }
}

export async function loadModels() {
  const vision = await import(new URL("../vendor/mediapipe/vision_bundle.mjs", import.meta.url).href);
  const fileset = await vision.FilesetResolver.forVisionTasks(wasmUrl);
  const hands = await create(vision.HandLandmarker, fileset, {
    baseOptions: { modelAssetPath: handModel, delegate: "GPU" }, runningMode: "VIDEO", numHands: 2,
    // A fast hand is a blurred hand. Letting go of it too early costs several pictures until it is found again, and with them the note.
    minHandDetectionConfidence: 0.42, minHandPresenceConfidence: 0.3, minTrackingConfidence: 0.3,
  }, "hand");
  const body = await create(vision.PoseLandmarker, fileset, {
    baseOptions: { modelAssetPath: bodyModel, delegate: "GPU" }, runningMode: "VIDEO", numPoses: 1,
    minPoseDetectionConfidence: 0.48, minPosePresenceConfidence: 0.46, minTrackingConfidence: 0.48, outputSegmentationMasks: false,
  }, "body");
  warm(hands);
  return { hands, body };
}
