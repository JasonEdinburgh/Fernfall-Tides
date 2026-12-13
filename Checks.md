# Fernfall Horizons · Tides 0.6.0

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
```

For just the numerical water tests use `npm run test:water`. The timing printed by flow-test.mjs covers the small 24 m test fixture only. Browser performance varies with the size of the active water area. To compare machines, try the same graphics settings and viewport, then test the same channel and the same reef camera. The Pine valley flight is useful for graphics checks but pauses game simulation during the benchmark.

## Limitations

Nearby wet edits can join into one rectangular simulation region. A long diagonal excavation can be expensive, and large brush changes can cause a brief hitch. Water uses 50 cm columns. Thin diagonal barriers, steep cascades and spray are approximate. Completely filling a sealed pocket with rock can displace the last water upward. Saved copies preserve water amounts. Velocities and the current weather and creature poses restart. The T. rex has a fixed route with local obstacle checks. There is no general pathfinding, hunting or multiplayer.

The demonstration video uses a scripted camera, the game's own roar and an accelerated filling sequence. The playable copy runs at its normal speed. The source kit and HTML include the Weather Study notice and the original dependency licences.
