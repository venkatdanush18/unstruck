<div align="center">

<img src="docs/images/hero-banner.jpg" alt="Unstruck — glowing vertical strings crossed by a champagne-gold harmonic wave" width="100%" />

<br />

<img src="docs/images/unstruck-icon.png" alt="Unstruck icon" width="82" />

# Unstruck

**Play six blue-and-white holographic 3D instruments and Air Strings with your bare hands — from a single link, offline-ready.**

[![Live Demo](https://img.shields.io/badge/try_live-GitHub_Pages-1E6BFF?style=flat-square)](https://venkatdanush18.github.io/unstruck/)
[![License](https://img.shields.io/badge/license-Venkat's_Tech_OSL_v1.0-1d1d20?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Web_%7C_macOS_%7C_Windows_%7C_Linux-1d1d20?style=flat-square)](#run-anywhere)
[![Offline](https://img.shields.io/badge/tracking-100%25_local_MediaPipe-5CB8FF?style=flat-square)](#architecture)
[![CI](https://img.shields.io/github/actions/workflow/status/venkatdanush18/unstruck/ci.yml?style=flat-square&label=checks)](https://github.com/venkatdanush18/unstruck/actions)

### [Open Unstruck in your browser →](https://venkatdanush18.github.io/unstruck/)

No install required — works in **Chrome, Edge, and Chromium** on **macOS, Windows, and Linux** (also installable as a standalone desktop PWA).

</div>

---

Unstruck is a dark-mode-only, camera-based gesture instrument for live performance. Three.js, MediaPipe, the hand/pose tracking models, the Urbanist font, and 31 CC0 audio samples all ship directly inside the app — **no CDN required**. Every fingertip (all five per hand, including thumb) is tracked independently with adaptive One-Euro smoothing in a dedicated worker thread.

<p align="center">
  <img src="docs/images/instruments-showcase.jpg" alt="Unstruck holographic glass instruments: guitar, keyboard, and drums" width="100%" />
</p>

<p align="center">
  <img src="docs/images/home-screen.png" alt="Unstruck dark-mode launch screen with rotating holographic guitar preview" width="100%" />
</p>

## What Makes It Feel Real

- **All 10 fingertips tracked individually (including both thumbs):** Every tip position and palm-normalized depth delta runs through an adaptive One-Euro filter with anatomical wrist pairing and side-continuity hysteresis.
- **Zero-latency, balanced audio engine:** Decoded samples are multi-channel peak-normalized and trimmed of leading silence at load time, routed through tube-style asymmetric amp models, stereo room reverb, dotted-eighth echo, and a master limiter.
- **60% blue / 40% white holographic light:** Custom GLSL shaders with fresnel rims, scan bands, bloom, turning measuring rings, drifting dust, and rising 3D music notes (verified automatically by `npm run measure`).
- **Dark mode only:** Monochrome glass chrome keeps the focus on the camera and blue-and-white holograms (no light-mode toggle).
- **Per-instrument expression:**
  - **Guitar & Metal:** Perspective-accurate per-string crossing across all 5 right-hand fingertips, downstroke/upstroke ordering, Easy Play `×` muted-string badges + subtle muted-tick feedback when plucked solo (fixing "dead string" confusion on `Am`/`C`/`Dm` and Metal power chords), Free Play sticky per-finger fret locking + **live pitch bend**, legato hammer-ons, and palm-mute near the bridge.
  - **Bass:** 5-finger fingerstyle plucking + **thumb slap boost**, optional pinch-pluck, Free Play live pitch bend, and dead-note feel.
  - **Piano:** All 10 fingers (including thumbs) with palm-normalized depth, velocity-mapped hammer brightness, and chord play.
  - **Synth:** Classic pinch-hold glissando + vertical brightness modulation **plus** independent 10-finger polyphonic tapping with smooth release.
  - **Drums:** Fist palm hits + open-hand 5-finger rolls, **center vs. rimshot** hit zones on snare/toms, **pinch-to-choke** cymbals/hi-hat, stereo kit panning, and per-pad debounce.
  - **Air Strings:** Create 5-note strings in mid-air and sweep with all 5 fingertips with screen-position **stereo panning**.

## Run Anywhere

### 1. Open from a Single Link (No Install — Recommended)

Open **[https://venkatdanush18.github.io/unstruck/](https://venkatdanush18.github.io/unstruck/)** in **Chrome, Edge, or Chromium** on **macOS, Windows, or Linux** and allow camera access.

- Install as a standalone desktop window via the **Install** button in Chrome/Edge's address bar (`manifest.webmanifest`).
- Deploy your own copy free on **GitHub Pages**, **Netlify**, **Vercel**, or **Cloudflare Pages** (zero build step — publish `.`; every path is relative).

### 2. Desktop Launchers (macOS, Windows, Linux)

Requires **Node.js 18+** and **Google Chrome** or **Microsoft Edge**.

- **macOS:** `npm run build:mac` then open `dist/Unstruck.app` (self-contained ~29 MB offline bundle with vendored MediaPipe/Three.js models and the 7-bar glass icon), or run `node launch.mjs`.
- **Windows:** double-click `Start Unstruck.bat` (extract the ZIP first).
- **Linux:** `bash desktop-app/launch-linux.sh` (or `node launch.mjs`).
- **Any OS (server only):** `npm start` → [http://localhost:4173](http://localhost:4173).

The launchers use ports `4174–4179`. Browsers store saved setups per origin, so use **Export / Import** to move setups between addresses.

## First Minute

There are three moves:

- **Strum** (Guitar, Metal, Bass): left hand picks the chord or fretted note along the neck; right hand sweeps or fingerpicks across the strings.
- **Tap** (Piano, Drums): move any fingertip (or a fist on Drums) down onto a key or pad.
- **Pinch** (Synth): pinch on a key and hold, slide to change the note, raise/lower for brightness — or tap keys directly with all 10 fingers.

Click **Learn the three moves** on the launch screen to practice each one, or open **More → Lessons** anytime.

## Keyboard & Foot Pedals

| Key | Action |
| --- | --- |
| `1`–`6`, `0` | Guitar, Synth, Metal, Piano, Bass, Drums, Air Strings |
| `Page Up` / `Page Down` | Previous or next instrument |
| `R` / `L` | Record / Loop |
| `S` / `T` / `E` | Sound panel / Next sound / Easy play |
| `M`, `↑`, `↓` | Metronome on/off, Tempo up/down |
| `Space` | Kick drum (in Drums) |
| `K` / `P` | Lock instrument / Pause Air Strings |
| `A`, `C`, `D`, `H` | Lessons, Calibrate, Stats, Help |
| `Esc` | Close the open panel |

## Instruments

| Instrument | Move | Sounds |
| --- | --- | --- |
| **Guitar** | Strum / Fingerpick | Clean, Crunch, Lead |
| **Synth** | Pinch / 10-Finger Tap | Lead, Pad, Pluck |
| **Metal** | Strum (power chords) / Palm-mute | Rhythm, Solo |
| **Piano** | 10-Finger Tap | Grand, Electric, Organ |
| **Bass** | Fingerstyle / Slap / Strum | Finger, Drive, Sub |
| **Drums** | Fist / 5-Finger Rolls / Rim / Choke | Studio, Electro |

**Easy play** (in Sound, on by default) splits the guitar neck into chords of the chosen key and snaps keys to the scale. Muted strings in Easy Play chords show a crisp `×` at the nut. Turn Easy play off to fret single strings with live pitch bend and reach every key.

## Extra Hand Gestures

Off by default so nothing triggers by accident (turn on under **More → Advanced**):
- **Guitar / Metal:** fist mutes (palm-mute near the bridge works anytime).
- **Bass:** pinch a string to pluck it.
- **Piano:** whole-hand tap plays a triad chord.
- **Synth:** raise hand while holding a note for filter brightness.
- **Entry poses** from Air Strings (hold `Shift` inside an instrument): 1–4 fingers for Guitar/Synth/Metal/Piano, thumbs up for Bass, fist for Drums. Two thumbs up (0.8 s) locks; two raised open palms (0.7 s) returns to Air Strings.
- **Air Strings:** clap once to pause, twice to clear; open palm + pinch moves a string; hold pinch 1 s and drag to bin to delete.

## Development & Checks

```sh
npm run check     # Syntax check across every JS/MJS file
npm test          # 50+ unit tests (hands, harmony, geometry, audio/launch/server/setups)
npm run measure   # Verifies every hologram stays within 60% blue / 40% white ±5%
```

See [DESIGN.md](DESIGN.md), [TESTING.md](TESTING.md), [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and [CHANGELOG.md](CHANGELOG.md).

## Credits & Privacy

- All 31 local CC0 audio samples are sourced from Freesound — see [public/samples/CREDITS.md](public/samples/CREDITS.md).
- Vendored libraries and licenses (`three.js`, `MediaPipe`, `Urbanist`, WebXR hand mesh) live in [vendor/](vendor/).
- Camera video, hand tracking, and audio run **100% locally in your browser**. Nothing is uploaded anywhere.

## License

Unstruck uses the custom **Venkat's Tech Open Source License v1.0** in [LICENSE](LICENSE). It grants broad permission to use, modify, and redistribute the software while preserving the copyright notice and trademark restrictions. This is a custom license and has not been reviewed or approved by the Open Source Initiative.
