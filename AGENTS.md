# Working on Fernfall Horizons · Tides

Start with README.md and src/island.js. You can usually add a game by changing only myGame. Keep the existing arguments and return a per-frame callback for animation. Use the existing renderer and loop. Preserve offline play, keyboard, touch, free flight, sculpting, undo and save unless the player asks to change them.

The generated Fernfall-Tides.html is a local preview. It is a complete offline game. Check its first script for direct edits before rebuilding. Preserve the player's saved seed, custom code, edits and water levels. Keep waterLevels and edits on separate lines at the end of the island object. The exporter replaces both lines every time.

## Water and wildlife

Jason chose “Flood only spaces connected to open water. Keep sealed caves dry.” in the Fernfall integration chat. He then approved “Save water levels too, even if the file gets bigger” in the save question for this version. Save actual depths along with terrain strokes in the player-initiated download. Replaying only the strokes cannot recover how long an inlet was left open.

- Use the existing terrain brush and refresh function for changes. Waterworks is a group of ordinary strokes. Check both above and below a bridge when changing a water query. Do not equate altitude below zero with being underwater.
- The player, reef and walkers read hydro.waterAt(x,y,z). A wet opening has both a floor and a water level. Its air above the level is dry. Keep the world clock independent of the camera and pause active simulation during settings and test flights.
- Run npm run test:tides for water and wildlife changes. The passage test advances the water clock while the pool fills and uses normal player inputs for swimming. The other test suites in Checks.md cover terrain, walkers, weather and flight.

## World generation

- Define geography in world coordinates in src/climate.js or src/field.js. Return the same result at a given seed and position regardless of the camera or the order in which the player travels. Both the atlas and the game call terrain.sample.
- The initial lagoon has a designed coastline. Other regions blend several continuous values. Tree placement uses independent random streams per location. Keep unrelated plants stable when making an edit.
- A future drawn map could supply height and moisture guides in the sampling code, before the independent edit layer. Store coordinates in metres and respect sea level at Y = 0. If the guide changes a large mountain, recompute altitude-dependent climate weights. There is no importer yet.
- Ordinary land uses a height per horizontal point. Solid 3D tiles support the arch and player edits. If you change the morph calculation in src/surface.js, update its shadow version, the matching root placement in src/flora.js and the checks in terrain-test.mjs. Run the tests and look at the result during flight.
- Match both tree models at the same origin, scale and orientation. Keep the paired opacity fades in src/flora.js aligned. Update the terrain displacement in src/canopy.js too if changing ground transitions. Check the settings in src/quality.js and run forest-test.mjs.
- The in-game stamp, refresh and undo handlers in src/game.js keep the ground, vegetation, water, animals and exported history in sync.

For graphics changes, keep the desktop and touch presets within the ranges in src/graphics.js. Use the same camera projection for the main render and the lens depth reconstruction. Preserve the player's camera, brush state, edits and custom game rules around test flights.

Use npm ci, npm run build and the checks described in Checks.md. Adapt the assertions when intentionally changing the world. The optional LAN helper should run only at the player's request.
