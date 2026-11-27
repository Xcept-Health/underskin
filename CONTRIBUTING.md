# Contributing

Thank you for helping improve Underskin. This project is maintained by Xcept Health.

## Getting started

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Use `?demo` to simulate a face, a hand and a pulse without a webcam,
and `?mode=explore&scope=body` to open the whole-body explorer directly.

## Before opening a pull request

- `npm run build` must pass (it type-checks with `tsc` before building).
- Keep code comments and documentation in **English**; user-facing text stays in **French** for now
  (an i18n layer is welcome as a dedicated contribution).
- Keep the visual language: monochrome UI, colour reserved for anatomy, 4 px grid, accessible controls.
- Test both modes (Mirror and Explore) and, when touching rendering, both looks (X-ray and Solid).
- For physiology or anatomy content, cite a reliable source in the pull request description.
- Do not commit generated files (`dist/`, `public/mediapipe/`, `underskin.html`).

## Models

Changes to `public/models/` must be reproducible with the scripts in `tools/` and remain under
CC BY-SA 2.1 JP (see `public/models/LICENSE.md`).

## Medical scope

This is an educational tool, not a medical device. Contributions must not add diagnostic claims.
Camera-based measurements must always be presented as estimates.

## Commit style

Short imperative subject line (for example `Add sagittal section to body mode`), with details in the body when useful.

## License

By contributing, you agree that your code contributions are licensed under the Apache License 2.0.
