# Changelog

All notable changes to Unstruck are documented in this file.

## [1.1.0] - 2026-12-28

### Added
- **Per-finger 10-tip tracking:** Tracks all five fingertips per hand (including both thumbs) with adaptive One-Euro smoothing tied to the Smoothing slider, palm-normalized depth deltas, and wrist velocity tracking.
- **Guitar & Bass realism:** Perspective-accurate per-string crossing across all 5 right-hand fingertips, Free Play sticky fret locking + live pitch bend, palm-mute detection near the bridge, Bass thumb slap boost, and `×` muted-string badges at the nut in Easy Play (plus quiet muted-tick feedback when a muted string is plucked solo).
- **Synth 10-finger polyphony:** Independent 5-finger tapping per hand with smooth per-finger lift release and vertical brightness, alongside the classic pinch-hold glissando.
- **Piano 10-finger chords:** Full thumb + 4-finger tracking with palm-normalized depth and polyphonic chord support.
- **Drums realism:** Fist palm strikes + open-hand 5-finger rolls, center vs. rimshot hit zones, pinch-to-choke cymbals/hi-hat, stereo kit panning, and per-pad debounce.
- **Air Strings:** All 5 fingertips trigger strings with screen-space stereo panning.
- **Single-link cross-platform web support:** Converted all asset/worker/sample URLs to relative paths, added `manifest.webmanifest` (installable PWA), `.nojekyll`, `.github/workflows/pages.yml`, `.github/workflows/ci.yml`, and `desktop-app/launch-linux.sh`.
- **Open-source documentation & visuals:** Hero banner, holographic instruments showcase, icon PNG, live launch screenshot, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, issue templates, and PR template.

### Fixed
- Fixed `updateChord` calling `playNote(null, ...)` when sliding in Lead/Solo mode on chords with muted bass strings.
- Guarded `stopRinging` against rare `InvalidStateError` on rapid re-strums, and fixed multi-channel peak normalization in `measureSample`.
- Locked the app to **dark mode only**, removing the non-essential light-mode toggle buttons, inline theme switcher script, and `V` shortcut.

### Removed
- Removed unused legacy `archive/guitar-renderer.js` and light-mode UI assets.

## [1.0.0] - 2026-12-24

- Initial modular offline-capable Unstruck release with vendored MediaPipe, Three.js, Urbanist font, 31 CC0 samples, 60/40 blue/white holographic shaders, Gesture Academy, looper, MIDI, and macOS/Windows launchers.
