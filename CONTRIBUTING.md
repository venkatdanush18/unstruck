# Contributing to Unstruck

Thank you for helping. Bug reports from real cameras and real computers are the most useful thing of all.

## Report a problem

Use the [bug report](https://github.com/venkatdanush18/unstruck/issues/new/choose). Say which instrument, computer and camera you used, and add the numbers from **Stats** (press `D`).

## Change the code

You need Node.js 18 or newer, and Chrome or Edge.

```sh
git clone https://github.com/venkatdanush18/unstruck.git
cd unstruck
npm start          # opens on http://localhost:4173
npm run check
npm test
npm run measure    # only after a change to src/hologram/ or theme.js
```

1. Make a branch and keep the change small.
2. Run the checks above. Try the instrument you changed with a real camera: [TESTING.md](TESTING.md) says what to look for.
3. Open a pull request and say what a player will notice.

## Rules of the project

- **No new dependencies.** The app has no framework and no build step. Electron is used only in `installers/`.
- **Relative addresses only** (`./file`), so the website, the local server and the desktop app all work.
- **Dark, black and white interface.** The color belongs to the instruments. See [DESIGN.md](DESIGN.md).
- **Do not rename saved data.** Setups, stars and recordings of real players depend on the names in browser storage.
- **Sounds and models** must be free to share, and are credited in `public/samples/CREDITS.md` or `vendor/README.md`.

## The desktop app

```sh
cd installers
npm ci
npm start             # opens the app from the project files
node build.mjs        # makes the download for this computer, in installers/out
```

The app keeps its data under `app://unstruck`. Changing that address would make players' saved work disappear. A new kind of file needs its type in both `server.mjs` and `installers/main.cjs`.

## Make a release

1. Set the version in `package.json` and describe it in `CHANGELOG.md`.
2. Push the commit to a branch named `release/<version>`. GitHub builds the app on real macOS, Windows and Linux machines and opens each one. Nothing is published.
3. When all three pass, merge to `main`. This also updates the website.
4. Push the tag, for example `v1.6.0`. The downloads appear under [Releases](https://github.com/venkatdanush18/unstruck/releases).
