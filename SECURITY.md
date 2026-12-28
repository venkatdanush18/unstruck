# Security Policy

## Privacy & Architecture

Unstruck processes camera frames, MediaPipe hand/pose tracking, microphone clap detection, and Web Audio synthesis **100% locally in the browser**. No video, audio, or biometric data leaves your device.

`server.mjs` binds strictly to `127.0.0.1`, blocks path traversal outside the app root, allows only `GET`/`HEAD`, and sets `X-Content-Type-Options: nosniff`.

## Reporting a Vulnerability

Please report security issues privately through a **GitHub Security Advisory** on this repository rather than opening a public issue. Include steps to reproduce, impact, OS/browser/Node version, and a minimal proof of concept if available.
