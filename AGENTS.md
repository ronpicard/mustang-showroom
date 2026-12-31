# Agent guide

## Commands

- `npm run dev` starts Vite, `npm test` runs the Node tests, and `npm run build` type-checks and bundles. There is no linter.
- A push to `main` tests, builds and publishes to GitHub Pages. Run all three commands and `npm audit --audit-level=high` first.

## Where things go

- `src/car/` holds the catalogue, dimensions and pure maths. Keep it free of three.js and the DOM.
- `src/render/` holds the scene. Builders return parts in car space, `carAssembly.ts` adds hinges and explode moves, and `cameraMath.ts` holds the testable camera sums. `Engine.ts` is the only file React talks to, through `engineApi.ts`.
- `src/ui/` holds the panels. Anything that covers the canvas needs `data-docked` and an `--edge` in the CSS so `insets.ts` can keep the car clear of it.

## Rules that are easy to break

- Units are inches. +Y is up, +Z is the nose and +X is the **driver's** (left) side. Mirrored parts list the passenger's object first.
- `envMapIntensity` works only when the material has its own `envMap`, which `Engine.ts` assigns.
- Take sizes from `dimensions.ts` and body surfaces from `bodyProfile.ts`, so seams keep meeting.
- Post-processing runs only on the top quality step, so check both `?quality=high` and `?quality=low`.
- Check visual changes in the browser at 320, 390, 768, 1280 and 1920 px, with the panels open, the car exploded and reduced motion on.

## Finishing

- Add or update tests for changed behaviour. Update `README.md` and the Unreleased section of `CHANGELOG.md` for anything a visitor would notice.
- Keep the sound credits in `README.md` and the About panel. Add only assets whose licence allows redistribution.
- Commit or push only when asked.
