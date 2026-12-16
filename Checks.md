# Fernfall Tides · Alice’s Wilds    •    Experimental edition 5

Run `npm run test:hills` for graded slopes, traverses, crest recovery, momentum loss through multiple trees and tree visibility from the follow camera. The playthrough charges through Cherry grove and Pine valley, then returns to the same fallen tree. `npm run test:water` includes a moving-camera check for shore flicker at 20 to 420 metres.

Run `npm run test:stampede` after rebuilding. The tests cover the grass trail, tree and shrub impacts, terrain edits, distant crowns, herd reactions, foot placement and particle limits. The browser tests enter Meadow run, charge through three saplings and check four running grazers. They travel away and back, adjust tree density, reopen two successive saves and verify a roar at rest with the speaker off. The touch test uses two simulated fingers in Chromium. A physical phone remains untested.

Run **npm run test:chase** for the follow camera and leg motion. The camera test replays the lagoon turn, hills, the meadow, turns, diving, the arch and two ravines. It also checks for skipped motion at 144 Hz. The leg test measures knee motion, ankle reach, planted toes and joint rotation on 20 routes. The two browser checks cover orbit, zoom, auto-follow on release, manual side view and the view cycle. Touch input is simulated in Chromium.

Run `npm run test:alice` on a rebuilt copy. It checks the light grid after digging, undo and travel, then compares paused frames with lighting enabled and disabled. It checks voxel counts, field of view, blade distances at 0 and 100 m, butterflies, fireflies and underwater visibility in desktop and simulated touch browsers.

Run `npm run test:wilds` for the density and ground cover tests, the T. rex shortcut, fast travel, the reef and graphics controls. The checks below describe the underlying Tides systems. All historical frame rates refer to earlier versions.

## New worlds and T. rex swimming

- `npm run test:world` compares original and gentler riverbanks, crosses a river in both directions and checks water after digging. It also opens a new world, reopens saved copies and tests diving and surfacing with keyboard and emulated touch controls.
- `npm run test:play` includes the T. rex wading through a natural channel, swimming under the stone arch, diving in the lagoon and floating in poured water. The dry land tests still cover charging, stepping sideways, falling and standing up.

## Corner map

`npm run test:map` checks the zoom buttons, keyboard controls, atlas travel, seed display, camera changes, T. rex movement, visibility setting and test flight in Chromium with desktop and emulated touch controls. Compare the map with the full atlas after moving, sculpting and undoing. A physical phone remains untested.

## Round brushes and weather

- `npm run test:round` checks the flat centre, tapered rim, repeated taps, smoothing across an existing edge, caves, water, undo and saved worlds. It also exercises the controls with a mouse and emulated touch in Chromium. A physical phone remains untested.
- `npm run test:play` includes those checks, the older rectangular tools and a T. rex crossing a three-metre hill and hollow in the meadow. Both use three one-metre steps and a twelve-metre radius. Taller hills with the same radius get steeper.
- `npm run test:weather` advances the simulation through two days. It checks passing showers, separate clock and weather controls, manual choices and pauses during settings and test flights.

## 0.7.1 measurements

## Tree density and water after sculpting

I ran the same meadow charge in separate copies of the game with the full forest. Each row represents three seconds of running after loading the strokes. The test used Chromium on a GeForce RTX 4060 Ti, a 1280 × 720 window and the Performance preset. The results exclude the time to apply a stroke. These are large test shapes on seed 7321. Frame rates vary between runs.

| Before starting the run | 0.7.0 average FPS | 0.7.1 average FPS |
|---|---:|---:|
| Untouched island | 136.2 | 141.1 |
| Diagonal wall across water | 20.3 | 142.4 |
| Flatten a 194 × 196 m area | 27.6 | 144.0 |
| Lower the same area and let water flood in | 25.0 | 84.5 |

An earlier wall run fell to 9.7 FPS, with about 80 ms per frame spent on water and less than 1 ms on the player. The wall created a rectangular grid with 186,624 water columns. Simulating the whole grid repeatedly and rebuilding its surface continued even when it was behind the camera. The new solver tracks where water can move. The renderer updates visible tiles when their water changes. All active pools still advance together. If water alone takes a full simulation step to compute, the game can defer further steps and limit the backlog.

Run `npm run bench:sculpt` after building, or `node sculpt-bench.mjs path/to/previous.html` for another build with the same game hook. The timing columns give the 95th percentile frame time and the average time per frame in water simulation and player updates, in milliseconds. Use `node runoff-test.mjs --stress` for additional large terrain and flood cases.

The tree checks count individual models and distant groups on desktop and emulated touch, including a trip down to 0% and back to 100%. The water checks cover displaced ocean water, sealed ponds, reversing flow, wet and dry tile edges, camera turns, a pool above a sea passage and recovery after a slow frame.

## 0.7.0 baseline

## Rampage

Tested in headless Chromium on Windows with WebGL 2. The browser reported an NVIDIA GeForce RTX 4060 Ti. The combined game checks used a 1400 × 840 desktop and emulated touch at 844 × 390 and 390 × 844. Physical phone performance and the audio mix remain unverified.

| Check | Result |
|---|---|
| Offline page | Correct local URL and title, world and controls visible. No external requests, error overlays, browser errors or warnings during the combined tests. |
| T. rex | Both runs went over the cliff, got up again and reached 19 m/s in the meadow. Checked steering, sidesteps, footwork, slow motion, snout camera, roar, weather, the stick and Run together, and switching back to Explorer. |
| Visibility | A palm blocked the animal in side view. Compared desktop and phone screenshots after adding a local fade to plants between the camera and the animal. Very close leaves can show a dotted edge. |
| Land and water | Drew each of the five new shapes with a mouse and by tapping two corners. Undid the first four, poured into the excavated fifth, saved, reopened and undid the excavation. Both saved pools contained water. Also tested a pour without any terrain history. |
| Terrain physics | Tested a 66 cm step, a wall and its removal, shallow water, a 242 m charge and recovery from a drop of more than 9 m using the live terrain data. |
| Graphics | Checked the actual rendering passes when toggling 3D clouds, shadows, reflections and fine lighting. Performance, High and Automatic presets and test flights also passed. |

Use the commands below to repeat the checks. The two new suites are `npm run test:play` and `npm run test:lighting`. For the browser portion of the first suite, `FERNFALL_SHOTS` can point to an existing folder for screenshots and saved HTML files.

Water stays local to the simulated area. On open slopes it can collect at the edge until further edits extend the area. A controlled dinosaur wades and can stop at a deep pool. Return to Explorer to swim. Vegetation and other dinosaurs do not stop the player. Natural terrain and edits do.

## Tides 0.6.0 baseline

## What the tests covered

I tested the offline game in headless Chromium on Windows and the water and creature code with Node.js. The browser reported an NVIDIA GeForce RTX 4060 Ti. Touch checks used emulation on the same PC. I did not run this on a physical phone, start a network service or audition the sound mix.

- **Swimming.** Starting at the overlook, the browser walked into the lagoon, floated with the camera about 33 cm above the surface and walked back onto land. The reef shortcut, dive and rise controls, moving underwater, digging the seabed and undo all worked. The touch test used the on-screen arrows.
- **Tunnels.** A first swim caught on a lip at the outlet. I added a fourth brush stroke to slope the exit and let swimmers slide along sloping ceilings. The new test filled a basin, jumped in, swam under solid rock, emerged in the lagoon and surfaced. The test advanced only the water clock during the long fill. Actual swimming used the same keyboard controls as play.
- **Water and saves.** Browser tests made a basin and channel on desktop and a basin and tunnel with touch controls. They dammed the inlet, downloaded a playable copy, opened it, measured the pool, then undid the dam. The centre depth went from 1.3194 m to 1.3190 m in one desktop run. The touch run read 1.1657 m and then 1.1712 m. Small differences are expected as the game resumes and water settles. The tests also checked offline requests and browser errors.
- **Water solver.** A sealed cavity below the sea stayed dry, while water under a bridge stayed wet. Two separate basins 24 m apart joined through a dug tunnel. The upstream level fell 61 cm and the second basin filled from the first. The accounting error was below 0.000001 cubic metres. The saved depth data for that case took 12,873 bytes. Both pool levels survived a direct snapshot and restore to within 0.00000001 m. The flow tests also checked flooded tunnels, sleep, undo, a distant edit and a dam.
- **T. rex.** Body, legs and jaw moved in the browser with the speaker enabled. The numerical tests followed the actual terrain circuit on desktop and touch geometry. Planted feet stayed fixed, eye blinks and jaw movement were present, and the animal stopped for a mound, cut or simulated flood and continued when clear. The generated roar waveform contained a finite signal.
- **The rest of the world.** The checks covered walking, flying, the atlas, settings, time of day, rain, storms, daylight, lightning, sound controls, the frame counter, brush changes, playable copies, undo near and far, terrain seams, tree detail, the five sauropod circuits, edit reactions and high-altitude water precision.

## How to repeat the checks

Use a development copy because browser checks create pictures and saved games in the current folder. Run `npm ci`, then build. Set `FERNFALL_BROWSER` to an installed Chromium executable or install the Playwright browser with `npx playwright install chromium`.

```sh
npm run build
npm test
npm run test:tides
npm run test:trails
npm run test:weather
npm run test:flight
npm run test:play
npm run test:lighting
```

For just the numerical water tests use `npm run test:water`. The timing printed by flow-test.mjs covers the small 24 m test fixture only. Browser performance varies with the size of the active water area. To compare machines, try the same graphics settings and viewport, then test the same channel and the same reef camera. The Pine valley flight is useful for graphics checks but pauses game simulation during the benchmark.

## Limitations

Nearby wet edits can join into one rectangular simulation region. A long diagonal excavation can be expensive, and large brush changes can cause a brief hitch. Water uses 50 cm columns. Thin diagonal barriers, steep cascades and spray are approximate. Completely filling a sealed pocket with rock can displace the last water upward. Saved copies preserve water amounts. Velocities and the current weather and creature poses restart. The T. rex has a fixed route with local obstacle checks. There is no general pathfinding, hunting or multiplayer.

The demonstration video uses a scripted camera, the game's own roar and an accelerated filling sequence. The playable copy runs at its normal speed. The source kit and HTML include the Weather Study notice and the original dependency licences.
