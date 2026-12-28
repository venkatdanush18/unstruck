# Contributing to Unstruck

Thanks for contributing to Unstruck! The project runs with zero build step and zero runtime npm dependencies.

## Setup

1. Clone the repo and start locally:
   ```sh
   git clone https://github.com/venkatdanush18/unstruck.git
   cd unstruck
   npm start
   ```
2. Run checks before opening a pull request:
   ```sh
   npm run check
   npm test
   ```
   If you modify `src/hologram/` or `theme.js`, also run `npm run measure`.

## Guidelines

- **Stay zero-dependency and relative-path safe:** Keep all URLs relative (`./...`) so single-link static hosting (GitHub Pages sub-paths) and localhost launchers both work.
- **Dark mode only:** Keep UI chrome monochrome dark glass so the 60/40 blue-and-white holograms stand out.
- **Audio assets:** Any new bundled sample must be CC0 or permissively licensed and credited in `public/samples/CREDITS.md`.
- **Keep tests green:** Test any tracking, geometry, or harmony changes across real camera input when possible.
