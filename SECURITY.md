# Security and privacy

## What stays on your computer

- **Camera and hand tracking.** Pictures are used at once and not stored, unless you press Film or Record a video.
- **Microphone.** Used only while you record, or for claps if you turn the extra gestures on.
- **Recordings, stars, set lists and setups.** Stored on your computer.

Unstruck has no tracking, no ads and no analytics.

## What can go online

Only an online account, which is optional and switched off until its owner sets it up ([docs/ACCOUNT_SETUP.md](docs/ACCOUNT_SETUP.md)). It stores your name, email, stars, set list and the recordings you choose to save.

The secret riff is a lock for one computer, like a short PIN. Do not rely on it to protect secrets.

## The desktop app

- The page runs in a sandbox, without access to your files, and may ask only for the camera, microphone, MIDI and full screen.
- Links to websites open in your normal browser.
- **Bring Work Over from Browser** opens a page on your own computer for a moment. It uses a one-time address and closes when the copy is finished.
- The downloads have no paid certificate, so macOS and Windows show a warning. Get them only from [Releases](https://github.com/venkatdanush18/unstruck/releases), and compare them with `SHA256SUMS.txt` if you want to be sure.

The local server for developers answers only your own computer (`127.0.0.1`) and serves only the project folder.

## Report a weakness

Please do not write the details in public. Open an [issue](https://github.com/venkatdanush18/unstruck/issues/new/choose) that says only that you found a weakness, and we will arrange a private way to send the rest. Only the newest version gets fixes.
