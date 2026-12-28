// Shared mutable state plus the fixed tables that describe instruments, scales, lessons and samples.
// This file never touches page elements, so tests can import it in Node.

export const pitchNames = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const scaleModes = [
  { id: "aminor", label: "A MINOR", notes: [9, 11, 0, 2, 4, 5, 7] },
  { id: "cmajor", label: "C MAJOR", notes: [0, 2, 4, 5, 7, 9, 11] },
  { id: "pentatonic", label: "A PENTA", notes: [9, 0, 2, 4, 7] },
  { id: "free", label: "FREE", notes: null },
  // Saved setups store a position in this list, so new scales only ever go at the end.
  { id: "eminor", label: "E MINOR", notes: [4, 6, 7, 9, 11, 0, 2] },
  { id: "gmajor", label: "G MAJOR", notes: [7, 9, 11, 0, 2, 4, 6] },
  { id: "dminor", label: "D MINOR", notes: [2, 4, 5, 7, 9, 10, 0] },
  { id: "ephrygian", label: "E PHRYG", notes: [4, 5, 7, 9, 11, 0, 2] },
  { id: "ablues", label: "A BLUES", notes: [9, 0, 2, 3, 4, 7] },
];
// The sounds of each instrument. The first is the default.
export const instrumentSounds = {
  guitar: [["clean", "Clean"], ["crunch", "Crunch"], ["lead", "Lead"]],
  metal: [["rhythm", "Rhythm"], ["solo", "Solo"]],
  bass: [["finger", "Finger"], ["drive", "Drive"], ["sub", "Sub"]],
  synth: [["lead", "Lead"], ["pad", "Pad"], ["pluck", "Pluck"]],
  piano: [["grand", "Grand"], ["electric", "Electric"], ["organ", "Organ"]],
  drums: [["studio", "Studio"], ["electro", "Electro"]],
};
export const defaultSounds = () => Object.fromEntries(Object.entries(instrumentSounds).map(([voice, [[id]]]) => [voice, id]));
export const strings = [];
export const voiceNames = { guitar: "GUITAR", synth: "SYNTH", metal: "METAL", piano: "PIANO", bass: "BASS", drums: "DRUMS" };
export const voiceMarks = { guitar: "∿", synth: "⌁", metal: "ϟ", piano: "♬", bass: "▰", drums: "◉" };
// How to play each instrument, in one sentence. Three moves cover all of them: strum, tap and pinch.
const strum = "Left hand picks the chord. Right hand sweeps across the strings.";
export const instrumentInstructions = {
  guitar: strum,
  metal: strum,
  bass: strum.replace("chord", "note"),
  piano: "Tap a key with one finger.",
  drums: "Move your hand down onto a drum.",
  synth: "Pinch on a key and hold. Slide to change the note.",
};
export const instrumentEntryMap = [
  { key: "one", voice: "guitar", label: "ONE FINGER" },
  { key: "two", voice: "synth", label: "TWO FINGERS" },
  { key: "three", voice: "metal", label: "THREE FINGERS" },
  { key: "four", voice: "piano", label: "FOUR FINGERS" },
  { key: "thumb", voice: "bass", label: "THUMBS UP" },
  { key: "fist", voice: "drums", label: "FIST" },
];
export const instrumentModes = new Set(instrumentEntryMap.map((gesture) => gesture.voice));

export function isInstrumentMode() { return instrumentModes.has(state.activeMode); }

const properName = (voice) => voice[0].toUpperCase() + voice.slice(1);

export const academyLessons = [
  ...instrumentEntryMap.flatMap((gesture) => [
    { type: "entry", id: `${gesture.voice}-entry`, voice: gesture.voice, entryKey: gesture.key, gesture: `${gesture.voice}-entry`, category: "ENTER INSTRUMENT", title: `Enter ${properName(gesture.voice)}`, prompt: `Show ${gesture.label.toLowerCase()} with one hand and hold it steady for 0.6 seconds.`, live: `${gesture.label} · HOLD STEADY` },
    { type: "play", id: `${gesture.voice}-play`, voice: gesture.voice, gesture: `${gesture.voice}-play`, category: "PLAY INSTRUMENT", title: `Play ${properName(gesture.voice)}`, prompt: instrumentInstructions[gesture.voice], live: ({ guitar: "PICK A CHORD AND STRUM", metal: "PICK A CHORD AND STRUM", bass: "PICK A NOTE AND SWEEP", synth: "PINCH ON A KEY", piano: "TAP A KEY", drums: "HIT A DRUM" })[gesture.voice] },
  ]),
  {
    type: "lock", id: "lock", category: "INSTRUMENT CONTROL", title: "Lock the instrument",
    prompt: "Show two thumbs up for 0.8 seconds. Repeat to unlock. While locked, nothing can switch your instrument.", live: "TWO THUMBS UP · HOLD",
  },
  { type: "air-return", id: "air-return", category: "AIR STRINGS", title: "Return to Air Strings", prompt: "Raise both open palms into the upper half of the camera and spread them apart. Hold for 0.7 seconds.", live: "RAISE + SPREAD BOTH OPEN PALMS" },
  {
    type: "create", id: "create", category: "AIR STRINGS", title: "Create one string",
    prompt: "Start two pinches close together. Stretch both hands far apart, then release. Practice strings are not kept.", live: "TWO PINCHES · CLOSE THEN FAR",
  },
  { type: "air-play", id: "air-play", category: "AIR STRINGS", title: "Pluck a string", prompt: "Sweep one hand across a string to play it. Different positions along the string play its notes.", live: "SWEEP ACROSS THE PRACTICE STRING" },
  {
    type: "move", id: "move", category: "AIR STRINGS", title: "Move a string",
    prompt: "Hold one palm open. Pinch with the other hand and move it sideways to carry a string.",
    live: "OPEN PALM + PINCH · MOVE", fingers: [1, 1, 1, 1, 1], secondFingers: [1, 0, 0, 0, 0],
  },
  {
    type: "trash", id: "trash", category: "AIR STRINGS", title: "Throw a string away",
    prompt: "Pinch a string and hold for one second to select it. Move your hand into the bin at the lower right, then release.",
    live: "PINCH · HOLD 1 SECOND · DROP IN BIN", fingers: [1, 0, 0, 0, 0],
  },
  { type: "clear", id: "clear", category: "AIR STRINGS", title: "Clear all strings", prompt: "Make two clear claps. Both must be detected within 0.7 seconds to clear the Air Strings canvas.", live: "TWO CLAPS · WITHIN 0.7 SECONDS" },
];
// The lessons most people need: play every instrument, then make and play a string. The rest teach the extra gestures.
export const basicLessons = [...["guitar", "piano", "synth", "drums", "bass", "metal"].map((voice) => `${voice}-play`), "create", "air-play"];
// One instrument for each of the three moves.
export const quickLessons = ["guitar-play", "piano-play", "synth-play"];
export const sampleSources = {
  piano: [
    [60, "68441_piano-c-wav_preview-hq.mp3"], [61, "68440_piano-c-wav_preview-hq.mp3"],
    [62, "68442_piano-d-wav_preview-hq.mp3"], [63, "68444_piano-eb-wav_preview-hq.mp3"],
    [64, "68443_piano-e-wav_preview-hq.mp3"], [65, "68446_piano-f-wav_preview-hq.mp3"],
    [66, "68445_piano-f-wav_preview-hq.mp3"], [67, "68448_piano-g-wav_preview-hq.mp3"],
    [68, "68447_piano-g-wav_preview-hq.mp3"], [69, "68437_piano-a-wav_preview-hq.mp3"],
    [70, "68439_piano-bb-wav_preview-hq.mp3"], [71, "68438_piano-b-wav_preview-hq.mp3"],
  ],
  guitar: [[40, "616334_40-wav_preview-hq.mp3"], [44, "616239_44-wav_preview-hq.mp3"], [48, "616241_48-wav_preview-hq.mp3"], [52, "616260_52-wav_preview-hq.mp3"], [56, "616264_56-wav_preview-hq.mp3"], [60, "616252_60-wav_preview-hq.mp3"], [64, "616256_64-wav_preview-hq.mp3"], [68, "616245_68-wav_preview-hq.mp3"], [72, "616274_72-wav_preview-hq.mp3"], [76, "616278_76-wav_preview-hq.mp3"], [80, "616243_80-wav_preview-hq.mp3"]],
  bass: [[31, "43943_bass-g1-wav_preview-hq.mp3"], [38, "43942_bass-d2-wav_preview-hq.mp3"], [43, "43944_bass-g2-wav_preview-hq.mp3"]],
  drums: [["kick", "274775_simple-kick-drum_preview-hq.mp3"], ["snare", "165208_rpeople-snare2-wav_preview-hq.mp3"], ["hat", "674296_hi-hat-closed-hit-clean_preview-hq.mp3"], ["tom", "46549_yamaha-maple-custom-tom-high-wav_preview-hq.mp3"], ["crash", "15585_lite-sab-crash-wav_preview-hq.mp3"]],
};
export const tone = { amp: 0.68, sustain: 1, room: 0.18, vibrato: 0.42 };
export const guitarTuning = [82.4069, 110, 146.832, 195.998, 246.942, 329.628];
export const guitarStringNames = ["Low E", "A", "D", "G", "B", "High E"];

const saved = (key, fallback) => {
  try { return window.localStorage.getItem(key) ?? fallback; } catch { return fallback; }
};

export function readSensitivity() {
  const value = Number(saved("resonance-pinch-sensitivity", ""));
  return value >= 0.22 && value <= 0.62 ? value : 0.36;
}

function readSmoothing() {
  const value = Number(saved("resonance-smoothing", "0.5"));
  return value >= 0 && value <= 1 ? value : 0.5;
}

export const state = {
  landmarker: undefined,
  bodyPose: undefined,
  bodyPoseSeenAt: -Infinity,
  lastPoseDetectionAt: -Infinity,
  audioContext: undefined,
  masterGain: undefined,
  analyser: undefined,
  roomGain: undefined,
  outputMeter: undefined,
  microphoneStream: undefined,
  instrumentHologram: undefined,
  academyHologram: undefined,
  activeMode: "air-strings",
  academyMode: false,
  academyLessonIndex: 0,
  academyPlan: [],
  academyPlanAt: 0,
  academyLessonPassed: false,
  academyLessonState: {},
  academyClapAt: 0,
  guitarFrets: Array(6).fill(0),
  guitarFretCandidates: Array(6).fill(0),
  guitarFretCandidateAt: Array(6).fill(-Infinity),
  guitarFretCandidateContacts: Array(6).fill(null),
  guitarFretContacts: Array(6).fill(null),
  guitarStringLastPlayedAt: Array(6).fill(0),
  guitarStringLastPluckedAt: Array(6).fill(-Infinity),
  sounds: defaultSounds(),
  assist: saved("resonance-easy-play", "1") !== "0",
  // Poses, claps, mutes and moving strings. Off by default, so only the playing itself is ever read from the hands.
  extras: saved("resonance-extra-gestures", "") === "1",
  coach: null,
  modeBeforeLessons: null,
  chord: null,
  chordZone: null,
  steadyBody: null,
  heldKeys: new Map(),
  activeVoice: "guitar",
  instrumentSamples: new Map(),
  sampleLoadPromise: null,
  midiAccess: null,
  midiOutput: null,
  midiEnabled: false,
  metroEnabled: false,
  metroNextAt: 0,
  metroBeat: 0,
  schedulerTimer: null,
  loopPosition: null,
  tempo: 92,
  voiceLocked: false,
  voiceLockGestureStartedAt: 0,
  voiceLockGestureAnchor: null,
  voiceLockGestureFired: false,
  voiceGestureKey: null,
  voiceGestureStartedAt: 0,
  voiceGestureAnchor: null,
  voiceGestureFired: false,
  activeScaleIndex: 0,
  musicActive: false,
  draft: null,
  drag: null,
  calibrationRun: null,
  sensitivity: readSensitivity(),
  smoothing: readSmoothing(),
  swapHands: saved("resonance-swap-hands", "") === "1",
  handFlipVotes: 0,
  switchHeld: false,
  deckHover: null,
  stageStarted: false,
  stageStarting: false,
  cameraStream: null,
  cameraLost: false,
  microphonePending: false,
  midiWaiting: false,
  lastVideoTime: -1,
  lastTrackedAt: -Infinity,
  pairCreateArmed: true,
  lastStringCreatedAt: -Infinity,
  creationHintShown: false,
  recording: false,
  recordStartedAt: 0,
  recordedNotes: [],
  recordedLength: 0,
  loopPlaying: false,
  lastClapAt: 0,
  pendingClapTimer: null,
  lastInstrumentAt: 0,
  noiseFloor: 0.009,
  previousRms: 0,
  frameScale: 1,
  trackedHands: [],
  hintTimer: undefined,
  nextStringId: 1,
};
