# Mustang Showroom

![The charcoal 1969 Mustang fastback on its turntable, reflected in the dark studio floor](public/preview.jpg)

Mustang Showroom puts a 1969 Ford Mustang SportsRoof, dressed in the John Wick "Boss 429" look, on a turntable in a dark photo studio. Walk round it, repaint it, open it up, rev it, or pull it apart into more than fifty named parts and read about each one. See the [live demo](https://ronpicard.github.io/mustang-showroom/), on a phone or a desktop.

It opens with the turntable turning, the lights on and the engine running. Browsers keep sound off until your first click, tap or key press.

There is no game and no scoring: it is a car to look at and take apart.

## What you can do

- **Look round it.** Drag to orbit and scroll or pinch to zoom, or jump to one of nine views, from the showcase to the driver's cabin, the engine bay and a front wheel. The car always fits in the space the panels leave free, and the camera swings round it instead of cutting through it.
- **Repaint it** in the film car's charcoal or seven genuine 1969 Ford colours.
- **Open it.** The hood, both doors and the trunk swing on their hinges, and each door takes its glass, handle and mirror with it.
- **Pull it apart.** The explode slider moves every panel, wheel, chassis component and engine part along its own path, and the car rises so nothing sinks into the floor.
- **Read about any part.** Click it on the car or find it in the parts list. The rest of the car turns glass-clear and the camera flies in. Step to the next or previous part from the details panel.
- **Start it and rev it.** Hold Rev or `Space`. The engine plays recordings of real V8s, shakes the engine bay, and winds down with a couple of pops when you switch it off.
- **Switch** the headlights, turntable and sound, and read the car's history under About.

The parts list and details panel can be closed at any size. On a phone the controls sit in one tabbed bar at the bottom. If your device asks for reduced motion, the turntable starts still and camera moves are instant.

## Keyboard

| Key | Action |
| --- | --- |
| `1` | Camera: Showcase |
| `2` | Camera: Front |
| `3` | Camera: Rear ¾ |
| `4` | Camera: Side |
| `5` | Camera: Rear |
| `6` | Camera: Top |
| `7` | Camera: Engine |
| `8` | Camera: Interior |
| `9` | Camera: Wheel |
| `E` | Toggle explode (0 ↔ 100) |
| `H` | Toggle the hood |
| `D` | Toggle both doors |
| `T` | Toggle the trunk |
| `L` | Toggle the headlights |
| `S` | Start or stop the engine |
| `Space` (hold) | Rev the engine, while it is running |
| `R` | Toggle the turntable |
| `P` | Next paint |
| `M` | Mute |
| `B` | Show or hide the parts list |
| `?` or `I` | About |
| `Escape` | Close About, else deselect the part |

Shortcuts are ignored while you type in the parts search, and combinations with Ctrl, Cmd or Alt are left to the browser.

## The car

The showroom models a 1969 Ford Mustang SportsRoof (fastback) from its published dimensions: the body panels, quad headlights, three-bar taillights, 17-inch five-spoke wheels, the unibody floor and suspension underneath, a big-block V8 in the engine bay, and the dashboard, seats and console inside. Its charcoal paint, black rally stripes, scoop, hood pins and spoilers are inspired by the John Wick film car rather than a factory-correct Boss 429 restoration. Some mechanical detail is simplified (single representative parts stand in for full assemblies such as the exhaust or the front suspension) so the whole car stays light enough to explode and orbit smoothly.

## Tech stack

- React 19 and TypeScript (strict) for the toolbar, parts, info and about panels
- Plain three.js for the showroom, the car and every material: clearcoat paint with metallic flake, chrome, glass that keeps its reflections, and a blurred mirror floor. A light tent drawn in a shader provides the reflections, with ambient occlusion and bloom where the device can afford them
- The car is built in code, no 3D model: its geometry is generated from named dimensions. The engine plays four short field recordings (start, idle loop, two rev blips, see [Sound credits](#sound-credits)) pitch-shifted through Web Audio to follow an rpm model; if they fail to load, the same model drives a V8 synthesised at start-up as looping exhaust-pulse waveforms (a cross-plane firing order through two pipe resonators). The latch, explode and light sounds are synthesised
- Vite for building and development
- Node's built-in test runner (`node:test`), no separate test framework
- No backend — paint choice, mute and turntable settings live in `localStorage`
- GitHub Actions and GitHub Pages for continuous deployment

## Project layout

The car's data and maths are kept separate from rendering, so the parts catalogue, dimensions and explode/hinge maths can be unit tested without a browser or a canvas:

```text
src/car/     the parts catalogue, dimensions, paint rack, facts and the explode/hinge maths — framework-free, no three.js, no DOM
src/render/  the three.js engine and its public API, the car builders (body, trim, wheels, chassis, engine bay, interior), materials, assembly and the showroom
src/audio.ts the Web Audio engine (starter, catch, idle, rev and shutdown, from the recordings or the synthesised loops) and the latch, explode and light sounds
src/engineSound.ts offline synthesis of the fallback V8 loops and the starter, pure maths with unit tests
public/sounds/ the engine recordings, cut to a start clip, a seamless idle loop and two rev blips
src/ui/      React components for the top bar, control dock, parts, details and about panels, plus keyboard shortcuts, panel measuring and settings storage
src/App.tsx  application state and wiring; src/main.tsx is the entry point
```

## Development

Requires Node >= 22.12.

| Command | Purpose |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the dev server |
| `npm test` | Run the car data, explode maths, camera maths, car geometry, UI and engine-sound tests |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Preview the production build locally |

Add `?quality=high` or `?quality=low` to the address to pin the rendering cost. Otherwise the engine steps it down when frames stay slow, and stops drawing when nothing moves.

## Deployment

The workflow in `.github/workflows/deploy.yml` runs on every push to `main`: it installs dependencies, runs the test suite, builds the production bundle, and publishes the `dist` output to GitHub Pages.

Vite is configured with a relative `base` in `vite.config.ts`, so the built asset paths resolve correctly whether the site is served from the domain root or from a repository subpath like `/mustang-showroom/`.

## Sound credits

The engine recordings under `public/sounds/` are cut from these Freesound clips:

- `engine-start.wav` (crank and catch) from [Studebaker V8 start](https://freesound.org/people/lonemonk/sounds/201988/) by lonemonk, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- `engine-idle.wav` and `engine-rev.wav` (idle loop and throttle blip) from [Chev 350 idle and revs](https://freesound.org/people/lonemonk/sounds/123685/) by lonemonk, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- `mustang-rev.wav` (hard-rev layer) from [1969 Mustang 302 rev](https://freesound.org/people/FlaxGod/sounds/653226/) by FlaxGod, [CC0](https://creativecommons.org/publicdomain/zero/1.0/)

Each was decoded from Freesound's preview encoding, trimmed, and written as mono 16-bit WAV; no other processing.

## License

[MIT](LICENSE)
