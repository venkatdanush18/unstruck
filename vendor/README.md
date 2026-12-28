# Bundled libraries

Resonance loads everything from this folder, so it starts without an internet connection.

| Folder | What | Version | License |
| --- | --- | --- | --- |
| `three/` | three.js | 0.187.0 | MIT |
| `mediapipe/` | MediaPipe tasks-vision (SIMD build) | 0.10.14 | Apache 2.0 |
| `models/` | MediaPipe hand landmarker and pose landmarker lite, float16 v1 | 1 | Apache 2.0 |
| `hand/` | Generic hand model from WebXR Input Profiles, smoothed and repacked | 1.0.20 | MIT |
| `fonts/` | Urbanist (variable, Latin) | Fontsource 5.3.1 | SIL OFL 1.1 |

License texts are in `licenses/`. The files are unmodified, except that a source-map comment was removed from `vision_bundle.mjs` and the hand model was smoothed and repacked.
