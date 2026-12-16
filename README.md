# Fernfall Tides · Alice’s Wilds

**Alice’s Wilds is a separate experiment built from Tides 0.9.0.** [Play in your browser](https://jasonedinburgh.github.io/Fernfall-Tides/) or open [docs/index.html](docs/index.html) locally with WebGL 2 and hardware acceleration. The single file plays offline. Saving downloads a playable copy with **Tides Wilds - Alice** in the filename. The game never scans your other worlds.

To build a local copy, use the `alices-wilds` branch with Node.js 22 or later. Run `npm ci`, then `npm run build` and open `Fernfall-Alices-Wilds.html`. Building locally leaves the published copy in `docs/index.html` alone.

Press **M → Meadow run** on seed 7321. Hold **Shift + W** to run toward the water, **C** to change the view, or **V** to walk among the flowers. Press **T** and try rain. Open **M → Lagoon reef** for the kelp beds. The gear lets you change tree density independently of grass and shrubs.

### Scatter the herd

On the original island choose **M → Meadow run** or **Settings → Play as a T. rex → Meadow run with the herd**. Four long-necked dinosaurs are grazing just ahead. Try **R** while standing still, or surprise them by charging straight down the slope. On touch screens hold **Run** and push the stick forward, or tap **Roar**. Turn the speaker on for snapping wood, rustling bushes and running feet. The herd can hear a roar even when the speaker is off.

At a run you crush bushes and leave a swath of flattened grass. At about 31 km/h you can knock over young trees. For a mature tree, build up more speed first. Bigger trunks slow the T. rex more when they snap. Try **M → Cherry grove**, press **V**, then hold **Shift + W** without steering. Stop and drag around to see the trail. The grass springs back as the grazers settle. The bigger dinosaurs on the old lagoon and meadow paths hurry along their routes when startled.

**Save a playable copy** includes broken trees and bushes. Pressing **X** restarts the dinosaur without repairing plants. To try the first charge again with everything intact, open the original game file, or start a fresh world using seed **7321** and **Original** riverbanks. Save your progress first if you want to keep it.

### Following the T. rex

The T. rex starts with the camera behind him. Drag or swipe to look around. Hold your finger or mouse button down to keep that angle while moving. Let go while running and the camera settles behind him again at your chosen zoom. When he stands still the view stays where you left it. Double-click to reset the angle and zoom. For a side view that stays put, press **C** once from Chase or tap **View**.

The camera checks the path back from the dinosaur’s body and looks farther ahead as he picks up speed. On steep banks he takes his weight off a foot early if the next step would overextend the knee. On a long climb he loses speed gradually. Keep running over the crest to build back up to 68.4 km/h. Only vegetation blocking the camera’s view of the T. rex fades away.

### Alice’s meadow

Butterflies flutter over the lagoon and the flower meadow. They scatter as you run past. Tap the clock and choose **Night** for fireflies or **Noon** to see the butterflies again. Heavy rain sends them into hiding.

Open the gear and look directly under **Graphics**. **Dense grass** adjusts the furthest blades from 0 to 100 metres. Try 100 on a PC. It costs more to draw the extra grass. The grass grows around both the camera and the T. rex. Turn it down to 0 to see the tufts, flowers and bushes on their own.

### Rendering changes

- **Distant forests** use a sparse grid of 4 × 3 × 4 m voxels. Each planted stand contributes its leading tree. The game fills cells for its trunk and crown, removes hidden interiors and draws the exposed cells with rounded surfaces and depth. The layer follows the height of the terrain as the ground detail changes.
- **Projected detail** depends on field of view, drawing resolution, tree scale and distance. A narrow view keeps more branches. Secondary twigs and their leaf sprays fade together as they approach a pixel in width. The distances in Settings are upper bounds.
- **Voxel lighting** estimates shade and reflected colour on nearby leaves and ground. The moving grid samples terrain and tree crowns every 3 m on desktop and 3.5 m on touch. It refreshes after edits, undo and density changes. This is a local approximation. Direct sunlight and moonlight still use shadow maps.

- Nearby grass blades bend in the wind and under the player’s T. rex. A second layer of tufts, ferns, flowering plants and shrubs extends out across the slopes. In the distance, simpler plants and the ground shader carry their colours farther.
- The tree generator uses the same seeded stands for near trees and distant crowns. It leaves broad clearings and lifts the branches above the route. The Tree density slider thins both mature and young trees. A broken tree loses its distant crown. Its trunk, branches and stump remain visible up close.
- Sculpting moves the roots. Flooding hides low plants in the affected opening until the water drains. Reeds and stone remain. Kelp, seagrass and corals grow in separate underwater patches.
- Nearby trees, grass and bushes use repeated meshes. The distant forest and lighting grids are for rendering. Tides keeps its half-metre terrain and water grid, collisions and saved water format.

After building, run `npm run test:stampede` to check the T. rex charge and saved vegetation. See [Checks.md](Checks.md) for the other tests. The browser checks require Playwright Chromium or a Chromium executable selected with the FERNFALL_BROWSER environment variable.

**Building a game?** Start with `myGame` in [src/island.js](src/island.js) and read the [game hooks](#game-hooks) for water, weather and dinosaur interactions.

## New worlds and swimming · 0.9.0

**Take a swim.** Choose **Be T. rex** at the starting overlook. Run straight towards the lagoon. The T. rex slows to wade, then paddles when the water gets deep enough. Hold **Z** to dive or **Space** to rise. Release to hold depth. On a phone use the arrows. Press **C** twice for a view over the snout.

**Try a different world.** Open the gear and choose **New world**. Enter a seed or press **Random** for a map preview. Choose **Gentler** for wider approaches to rivers. Some mountain gorges remain steep. **Play in new tab** leaves your current world open. **Download playable world** keeps the new world as an offline file. Save your progress before closing a tab.

The original is **7321 · Original**. Every seed keeps a familiar starting lagoon. Beyond the island, the seed determines the coastline, mountain ranges, river channels, climate and vegetation. The cliff and uphill runs use fixed coordinates chosen for 7321. Meadow run with the herd is available on 7321. On other seeds, try a destination in the atlas instead.

**Find your way.** The top-right map follows you. North stays up. The yellow arrow points where the explorer or T. rex faces, even when the camera orbits the dinosaur. Use **+** and **−** on the map or keyboard to zoom. Tap the map or press **M** for the full travel atlas, coordinates and seed. Turn off **Show corner map** in Settings for a clear view. On very small phones the map makes room for the sculpting toolbar.

The maps show the terrain, including sculpted ground, with water coloured by sea level. They do not track the moving surface of poured water. To keep a favourite world, choose **Save a playable copy**. Its filename includes the seed and marks gentler rivers when selected. The seed and riverbank setting recreate the starting terrain in this version. The saved copy also contains your buildings and water levels.

**Try a hill climb.** Pick **Charge through the meadow**, press **B**, then choose **Raise**. Leave Radius at 12 m and Step at 1 m. Click the same spot three times. Press **V** and walk up the hill. For a shallower slope, use a larger brush or smaller steps.

**For a clearer run**, open the gear and try **Tree density** at **5%**. The slider thins the forest all the way to the horizon. Set it to **0%** for open terrain or **100%** to bring every tree back in its original spot. Grass, shrubs and rocks have separate controls. Switching graphics presets keeps your choice until you close or reload the page.

Press **V** or choose **Be T. rex** on the ground or while flying. You start on the surface at your location, or on nearby suitable land. Press **V** again to explore on foot. **B** takes you straight from the animal to a flying view with the sculpting tools open. Make a course, point the camera along it, then press **V** to run it. The original beach T. rex still walks its route.

**For a quick tumble**, open the gear, expand **Play as a T. rex** and choose **Try a cliff run**. Hold W until you go over the edge, then release it. Watch the tail bend on impact and the feet find their way back under the body. **X** restarts the run. **Charge through the meadow** gives you a long stretch of open ground. These two starting points use the original seed 7321. Sculpting can change both routes.

| While playing as the T. rex | Controls |
|---|---|
| Walk, turn, brake and reverse | W, A, D and S, or the arrow keys |
| Charge | Shift + W. Allow room to slow down. |
| Sidestep at walking pace | Q and E, or Ctrl + left or right arrow |
| Roar | R at any time, or Space on land. Turn on the speaker for sound. |
| Dive and surface | Z and Space while swimming |
| Look, zoom and centre | Drag, scroll and double-click |
| Change view | C cycles chase, side, snout and overhead |
| Slow motion and footwork | L for half speed, F for the skeleton and foot placement |
| Explore or sculpt | V or B |

On touch screens, push the stick forward and hold **Run** with the other hand. Tap **Sidestep** to switch between turning and stepping sideways. Swipe to orbit and pinch to zoom. The gear also has the scale colours, slow motion and footwork controls. Choosing a destination other than Meadow run returns you to Explorer. Press **T** or tap the clock for sunsets and storms in either mode.

The T. rex can step up low ledges, climb slopes, wade in shallow water and swim across deep channels. Steep walls can stop a run. Press **X** to restart or **V**, then **F** and **Space** to fly out. As in Explorer, trees, scenery and other animals allow passage. The skeleton and tail react to the ground. Very narrow tunnels and overhangs are approximate.

## Build a course and fill a pool

Open **Sculpt**. **Raise**, **Lower** and **Flatten** start with a round brush. The dashed ring marks the centre where the brush acts at full strength. The effect tapers to zero at the outer edge. On a touch screen, hold a finger still to see the brush and lift it to apply. Drag to look around.

- **Raise** lifts low ground to the centre height plus one step. **Lower** cuts high ground to the centre height minus one step. Click or tap the same spot again to build a taller hill or dig deeper. Each press gets its own undo. A tall hill with a small radius can still be very steep.
- **Flatten** levels the middle to the height you point at. **Smooth** blends each point towards the surrounding heights. For a softer bank, put the middle of the brush across the sharp edge and tap a few times.
- **Rectangle** brings back the two-corner tools. Drag or tap opposite corners. The first corner sets the reference height. Right-drag to look around on a PC. Cancel a first point with **Cancel** or Escape.
- **Dig** and **Build** work on individual points, including inside caves. For **Wall**, drag a line or tap both ends. **Enclose** builds four walls.

Try **Lower** at 3 m depth on a flat hillside. Choose **Pour**, set the radius and tap the open ground in the pit. Each tap drops a sphere's worth of water. At a 3 m radius that is about 113 cubic metres. Cut a lower outlet and watch it drain. Pour fills the top opening exposed to the sky. Water enters the simulation immediately, even during the splash. Undo changes the land only. The water keeps flowing, including through a newly opened gap.

Raising a terrace in open water lets the displaced water escape to sea. A sealed pool keeps its water and can overflow if you raise its floor. Large edits can take a moment to build. During a very large flood the water may briefly run more slowly so you can keep playing.

Use **Save a playable copy** before closing. It keeps broken trees and bushes, sculpted shapes and water levels, including water poured on untouched ground. Reopening starts you at the overlook in Explorer. A run, camera, scale colour and graphics choices are temporary. Keep the downloaded file separate from the build. Old HTML saves remain playable with their own version of the game.

For slower computers, open the gear and choose **Performance**. This switches off voxel lighting, 3D cloud lighting, sun and moon shadows, water reflections and fine lighting with higher resolution. Each has a separate switch. Try turning them back on one by one while watching the frame counter. Swimming, sculpting, weather, the clock and dinosaur physics remain available.

## Atlas shortcuts

Press **M** or tap the map. **Meadow run** places you in chase view on seed 7321. On every seed, the atlas offers these three other shortcuts.

- **Lagoon reef** starts you underwater beside the coral. Look where you want to swim and move forward. **C** dives and **Space** rises. On a phone use the arrows. Come up slowly to float or stop underwater to hold your depth. Swimming starts automatically when you walk into deep water. If flying, press **F** to land. You can sculpt underwater and inside tunnels.
- **T. rex beach** takes you to the eastern clearing. Look for an amber dinosaur strolling among the trees. Enable island sounds with the speaker button and press **R** or tap **Roar**. With sound off the jaw and neck still animate. This rex walks a circuit and does not chase the player.
- **Waterworks** lets you try the brush at the lagoon from above. Opening it makes no changes. **Dig basin** excavates a pit. Pick **Channel** to cut the bank or **Tunnel** to open a passage underneath. Choose **Dam** to plug it. The water you trapped stays in the pit. Dig your own lower outlet to drain it. Try one inlet at a time in a fresh copy for the clearest comparison.

Give water time to flow. Watch the depth at the centre of the pit. The first trickle can take several seconds to reach the gauge. Once it reads **Dive**, tap it to jump into the pool. To swim the full length of the preset tunnel, wait until the reading passes 4 m, then dive and swim straight ahead, rising at the far end. This can take several minutes of filling. The included preset uses the original coastline and works best on seed 7321. Done closes the tools. The island remains editable.

All four Waterworks tools change the actual landscape using the normal brushes. The curved arrow undoes the last brush stroke anywhere on the island. Tunnel takes four overlapping strokes. Undo restores the terrain and lets the water respond to the new shape. Water that has already flowed through a gap can remain trapped when the gap is sealed.

## Water anywhere you sculpt

Try digging below sea level under dry land. Leave a thick wall between the hollow and open water. The space stays dry while sealed. Connect it to the lagoon or another flooded passage and water can run through. To drain an upper pool, dig from below its waterline to a lower spot. A tunnel that rises above the water level will block the flow.

The unedited ocean is a reservoir at sea level. Pouring water or sculpting near the waterline creates local simulation grids. Neighbouring grids merge as you extend a canal. Settled grids sleep. Other active grids keep flowing while you travel. On an open slope, runoff can gather at the edge of a simulated area. Extend the channel to grow the area. Extremely long diagonal canals can cost more memory and processor time because the grid includes the space between the bends.

The solver uses half-metre columns. A column can have multiple openings, each with its own floor, ceiling and water volume. Water crosses only through overlapping openings. Thin walls and narrow gaps may be missed. Filling a sealed pocket completely with rock can displace the last water upward. Rain and the decorative waterfall do not add water. There is no erosion or simulated air pressure.

Use **Settings → Save a playable copy**. This stores land edits and water levels in the downloaded game. The file grows as the wetted area grows. Each new copy restores the terrain first, then the amount of water in its openings. Motion starts again from those levels. Individual wave speeds are not part of a save.

## Meet the walkers

Watch the blue adult and amber calf from the opening view. Fly right across the lagoon to find a third dinosaur near the eastern shore. The six gliders are still circling overhead.

Press **M** and choose **Flower meadow**. Two big sauropods follow a much longer trail through the flowers. Fly down and move alongside one to see how its feet plant and how its body leans into the slope. The meadow pair lives on the original seed, 7321. On a different seed look around the home lagoon.

Try **E → Dig** with a two-metre brush where a dinosaur will step in a few seconds. A big enough hole or mound makes it wait. Undo the stroke to let it walk on. You can dig underneath a trail if you leave the surface intact. A dinosaur whose current ledge disappears moves to a supported spot on its trail. If you remove all safe stretches it stays out of view until it has space to stand again.

The dinosaurs use fixed routes. They have no general pathfinding or collision with the player. Heads and tails can pass through some branches and player-built structures. The simulation pauses for distant herds. Reopening a saved copy starts each animal on its trail and checks the saved ground again.

## See the weather

The clock and automatic weather start on. A full day takes four minutes of play. Clear skies, breezes and passing showers come and go independently of the time. The automatic showers have no lightning.

1. Click the clock at the top left or press **T**. Pick **Sunset**. Watch the change in the waterfall, lagoon, shadows and hills. Moving the slider or picking a time pauses the clock. Select **Run clock** to resume.
2. Select **Noon** and close the panel. Enable the speaker at the bottom right for island sounds. On a phone the speaker is at the top right.
3. Press **F** and hold **Shift + Space** for three seconds to rise above the palms. Choose **Storm ahead** to place a shower about a kilometre in front of you. It drifts toward your starting point. The readout shows the distance to the centre.
4. Look toward the storm and fly with **Shift + W**. Listen for rain, watch the water, and notice how long it takes to hear thunder after each flash. Try flying straight through the storm. **Rain here** brings a new shower to your location immediately. Storms include occasional lightning flashes.
5. For a dry sky choose **Clear sky** or **Breezy**. The first has a few light clouds. The second has more cloud cover and wind. Choosing weather turns off automatic changes. Select **Automatic** to resume them.

Only one storm is active at a time. Choosing another places a fresh one. Clouds are rendered overhead. The flight ceiling remains below the cloud base. Time, weather and the sound setting reset on reopening. **Settings → Save a playable copy** still includes the game rules, seed, sculpting edits and water levels.

### A game idea

In `src/island.js`, the function `myGame` now also gets a live `weather` object. Here's a small challenge to give a game agent.

> Add a rescue quest. Place a glowing nest on a hill. Show a message when weather.rain exceeds 0.3. Award a point for reaching the nest before the rain stops. Preserve the controls, game loop and sculpt tool.

`weather.hour` runs from 0 to 24 and `weather.rain` is the current rain intensity from 0 to 1. `weather.storm` contains the centre X, centre Z, radius in metres and current strength, in that order. Treat these values as read-only. You can read `weather.strike` and `weather.bolt` to respond to lightning.

To explore the new view, click the gear and select **High**. Open the map with **M** and visit **Glacier peaks**. Look across the river to see the distant forest, then try **Pine valley** and skim the treetops. The number in the top right shows frames per second (FPS). A higher number means more frames were drawn in the same time. It refreshes roughly every 0.6 seconds during play. A browser or monitor can limit the result.

## Compare graphics on two computers

1. Open the gear and choose **High**. Check the GPU name and render resolution above **Test flight**. Some browsers hide the GPU name. When comparing two screens, reopen Settings on the other screen to check the renderer again.
2. Select **Test flight**. There is a short warm-up, followed by eight seconds through Pine valley. The game returns to your starting view and shows the average FPS and how long 95% of frames took. Lower frame times are better. Press Escape or Cancel to stop early.
3. For a fair comparison, use the same file, browser, preset and render resolution on both computers. Leave the tab visible and close other demanding games if practical. Repeat with **Ultra**. The result is most useful when you can compare the same run under similar conditions.
4. To keep the horizon and add plants near your feet, start on High, change **Ground cover** to **Dense** and slide **Tufts & shrubs** to about **120 m**. The preset changes to Custom. Releasing a slider applies it. Choose a preset to restore its values.

**View distance** controls the landscape and grouped canopy. **Individual trees** adjusts the range at which you can pick out separate trees. **Detailed branches** controls how far the most detailed tree models reach. **Tufts & shrubs** controls the range of smaller plants and rocks. **Ground cover** changes their abundance. Lush and Dense add clusters of flowers, grass, reeds, ferns and stones where the habitat suits them. **Fine lighting & resolution** also affects the render resolution. Turn it off to save GPU work.

These settings apply to the open copy. Each launch starts on Automatic. A saved game carries your land edits and game rules. GPU names, scores and graphics settings stay out of the downloaded game.

## Try a flight through the arch

Press **F** and hold **Space** briefly to get above the palms. Drag to turn a little to the right, aim through the rock arch and hold **W**. Once you reach open water, climb to see the mountains beyond the lagoon.

| Action | PC controls |
| --- | --- |
| Walk or fly | W A S D or arrow keys. Hold Shift to speed up. |
| Look | Drag, or double-click for continuous mouse control. Escape releases the mouse. |
| Take off or land | F |
| Show or hide FPS | F3 or Settings → Show frame rate |
| Jump or climb | Space |
| Fly down or dive | C |
| Rise through the water | Space |
| Roar near the T. rex | R |
| Time and weather | T or the clock at the top left |
| Travel | M or the folded map button |
| Change the land | E or Sculpt |
| Undo a change | Ctrl+Z, Command+Z or the curved arrow |
| Sound | The speaker toggles waves, footsteps and bird calls. |
| Adjust graphics or save | Gear button. Performance reduces resolution and skips reflections and some lighting effects. |

## Where to go

The atlas draws the actual terrain around you. The yellow arrow shows your position and heading. Choose a number or a name to arrive in flight. Try **Glacier peaks** for a view across the rivers, **Mangrove maze** to see roots in the shallows, or **Flower meadow** for a place to build. **Home lagoon** takes you back to the original overlook and leaves your changes in place.

Click or tap any unmarked point to fly there. Zoom out with the minus button for a longer trip. Reopening the atlas centres it on your new position, so you can keep travelling well beyond the eleven named lookouts.

## Make a tunnel and keep it

1. Visit **Red mesas**. Fly down to a cliff and face it from a few metres away.
2. Press **E**, choose **Dig** and try a 2 or 3 metre radius. Click the wall, then keep digging into the hollow. Leave some rock overhead. Keep it sealed from open water if you want to stay dry.
3. Choose **Build** to grow a ledge or raise a hill. Smaller brushes work well around doorways. Fly while editing, or choose **Done** to explore. Use Undo to take back a stroke.
4. Choose **Settings → Save a playable copy** before closing. A new HTML file downloads with the terrain changes inside it. Open that copy to keep going. It starts at the overlook. Choose **Settings → Fly to last edit** to get back to your project.

There is no automatic save or cloud account. The file grows with each edit. The camera, sound and graphics preferences reset when a file opens. Keep earlier copies under different names if you want to go back to them.

## Play on a phone

Landscape gives the widest view. Use the left stick to move and swipe anywhere on the scenery to look. Tap **Fly** and use the arrows to change altitude. Tap the terrain in Sculpt mode. Some phone file preview apps do not run WebGL or JavaScript. You can use the phone's browser over your home network instead.

1. Build the game from source on your PC or put the downloaded HTML beside the two phone helper files from this repository. Connect both devices to the same trusted private network. The optional helper uses Node.js on the PC and needs no npm install.
2. On Windows double-click **Play on phone.cmd**. On macOS or Linux run `node phone.mjs --lan` from that folder. Choose the number of your home network interface. If unsure, press Enter to cancel.
3. Open the full address shown in the window on the phone, including the letters after the slash. It changes each time. If Windows asks, allow private networks only. A guest Wi-Fi network may block communication between devices.
4. Close the window or press Ctrl+C when finished. While it runs, anyone on that network with the link can open Fernfall-Alices-Wilds.html. The helper serves that single file and accepts no uploads. It does not publish to the internet. To host one of your saved versions, put a copy in its own folder with the two helper files and name the copy Fernfall-Alices-Wilds.html.

## Make a game of your own

**Start with `src/island.js`.** Give that small file to an agent for a simple game change. The opening script of the playable HTML contains the same settings and `myGame` function in plain text. You can edit that section in a copy and refresh the browser without installing anything.

> Help me add a treasure hunt to Fernfall Horizons. Change only myGame. Put three floating golden eggs along the beach near the starting lagoon. Pick them up when I get close, show the count using notify and tell me when I have them all. Use the THREE, scene, camera and terrain objects already passed to the function. Return the complete island.js file.

- Try changing the title or flightSpeed. In a clean copy, set seed to a whole number and gentleRivers to true or false. Keep both values unchanged when replaying a saved world. The atlas searches for matching lookouts on other seeds.
- The example in myGame adds a bobbing ball. Use `camera.position` to find the player. Add meshes to `scene`. Return a function to animate them. It receives game time and frame duration in seconds.
- Coordinates are in metres. X points right from the desktop start, Y points up and the opening view faces negative Z. Sea level is 0. Start is at X 0, Z 43. The waterfall is near X −19, Z −23. The rock arch is at X 17, Z −30.
- `terrain.height(x,z)` gives the highest ground. `terrain.ground(x,z,ceiling)` searches down from inside a cave. `terrain.density(x,y,z)` is positive inside solid ground. `terrain.sample(x,z)` describes the original height and climate before brush strokes.
- Use the in-game sculpt tool to keep water, plants, undo and the saved list in sync. Raw terrain.edit calls alone will not update all of them.

### Rebuild from source

Use Node.js 22 or later. Building overwrites Fernfall-Alices-Wilds.html. Preserve a hand-edited or saved copy under its own name. To work on a saved Horizons landscape, bring its seed, edits, matching waterLevels and brokenPlants if present and any custom game rules into src/island.js before rebuilding.

```sh
npm ci
npm run build
```

See [Checks.md](Checks.md) for tests and a repeatable flight, [Forest-notes.md](Forest-notes.md) for the renderer and video research, and [Field-notes.md](Field-notes.md) for the biome inventory and design influences.

| File | What it does |
| --- | --- |
| src/island.js | World settings and custom game rules |
| src/climate.js | Land, sea, ridges, valleys, temperature, rain and habitat weights |
| src/field.js | Home lagoon, base height, sculpting history, caves and collision queries |
| src/surface.js | Terrain tiles, transitions between triangle sizes and ground materials |
| src/volume.js | Editable 3D surfaces, tunnel roofs and overhangs |
| src/woodland.js | Shared grove placement, species, density and clearing rules |
| src/flora.js | Tree placement, full-size opacity fades, bushes, grass, rocks, flowers and wind |
| src/bark.js and src/crowns.js | Trunk detail and simplified individual tree models |
| src/forest-volume.js and src/canopy.js | Distant trunk and crown voxels, terrain attachment and rendering |
| src/voxel-light.js | Local sky visibility and reflected colour |
| src/butterflies.js | Daytime butterflies and night fireflies |
| src/quality.js and src/graphics.js | Presets, custom distances, frame counter and WebGL renderer name |
| src/flight.js | Repeatable eight-second flight and frame timing |
| src/depth.js | Extra depth precision when flying high |
| src/atlas.js | Relief map, zoom and lookouts |
| src/hydro.js and src/flow.js | Regions, water level queries, snapshots and moving water |
| src/flow-mesh.js | Local water surfaces and currents |
| src/reef.js | Fish and seabed plants |
| src/world-picker.js | New world preview, seed, riverbanks and offline exports |
| src/minimap.js | Corner map and local zoom |
| src/rex/ | Rex model, skeleton, route, blink and voice |
| src/sidestep/ and src/rex-controls.js | Player T. rex, gait, falls, cameras and controls |
| src/brush-panel.js, src/earthworks.js, src/picking.js and src/area-preview.js | Sculpting tools, shapes and previews |
| src/tools.js | Falling water and splash effects for Pour |
| src/fauna.js | Herd locations, sizes, colours and glider flights |
| src/animal.js | Procedural shapes, markings and breathing |
| src/rig.js | Skeleton, knee and elbow bends, pad orientation and tail movement |
| src/trails.js | Walking routes, foot placement and stops at obstacles |
| src/weather.js, src/sky.js and src/rain.js | Clock, storm, lighting, clouds, rain and lightning |
| src/world.js and src/lens.js | Sunlight, water, sky, reflections and final shading |
| src/audio.js | Synthesized sound |
| src/game.js | Movement, controls, edit history and export |
| src/index.html and src/style.css | On-screen controls and layout |
| build.mjs | Combines source, dependencies, fonts and sky into one file |

### What changes with distance

The world grows as you move. Distances below are maximum ranges. Field of view, tree size and screen resolution can shorten the branch and tree ranges. Terrain and grouped treetops blend into haze near the horizon.

| Device and setting | Detailed trees | Individual trees | Horizon |
| --- | ---: | ---: | ---: |
| PC Ultra | 244 m | 840 m | 3,712 m |
| PC High | 174 m | 704 m | 3,200 m |
| PC Automatic | 142 m | 592 m | 2,560 m |
| PC Performance | 96 m | 432 m | 1,472 m |
| Touch Ultra | 156 m | 576 m | 2,496 m |
| Touch High | 104 m | 488 m | 2,048 m |
| Touch Automatic | 68 m | 368 m | 1,248 m |
| Touch Performance | 58 m | 320 m | 1,024 m |

On Automatic, detailed grass and shrubs reach 90 m on desktop and 44 m on touch. Simpler hillside clusters extend to about 212 m and 103 m respectively. Dense grass reaches 55 m on desktop and 32 m on touch. The finest blades reach 24 m and 16 m respectively.

Custom ranges extend to 4,096 m on desktop and 2,816 m on touch. On PC, Automatic can drop to Performance after sustained slow frames. Settings shows the active horizon distance. The touch profile keeps a shorter view to reduce the load.

Nearby ground has a sample every 50 cm, up from every 80 cm in the original. As a point gets farther away it moves gradually toward the simpler surface. Neighbouring points can be partway through the change at different times. The engine then swaps the underlying triangles. Edits and the natural arch keep their small 3D cells so their openings survive.

The game has no built-in island boundary. Very long journeys will eventually run into computer coordinate precision limits. Fast travel can briefly pause while the new area grows. Small plants fade nearby. Individual trees retain their size while their two models crossfade. In the distance the forest becomes a layer of trunk and crown voxels. Their outlines can still change as you approach. Many widely separated sculptures in view can slow a device down.

The open sea remains at Y = 0. The camera adjusts its depth precision when it has plenty of clear space underneath. Distant ripples blend away as they become smaller than a pixel. The waterfall has a fixed source, so major changes at its lip can interrupt it. Terrain stops the camera. Plants, dinosaurs and decorative rocks allow you to walk through them. Shared worlds and a sketch importer are future ideas.

The animal models and landscape were made for Fernfall. The HTML includes the Three.js MIT notice and licences for Cormorant Garamond and DM Sans. No Afterlight, Minecraft or Path of Titans code, models or textures are bundled.

### Game hooks

Keep the object passed to `myGame` and read its `playerRex` property during play. The player model is created the first time someone chooses **Be T. rex**. When `playerRex?.active` is true, use `playerRex.actor.x` and `playerRex.actor.z` to locate the animal. The camera may be many metres away.

The `myGame` hook receives `hydro` and `rex` along with the usual objects. Read `weather.underwater` to check the camera. For any location, `hydro.waterAt(x,y,z)` returns null for a dry or solid interval. In a wet opening it returns the floor, ceiling, water level and depth. The query point is underwater if the returned level exceeds y. A bridge and the space under it can have different results. Use `rex?.skin.position` to find the rex when visible and `rex?.roar()` to animate a call. Sound follows the existing speaker control.

### How the feet work

The four legs take turns swinging. The toes and the centre of each planted foot stay at the same place in the world while the body moves past. The skeleton bends each leg to reach its target without stretching the bones. The body pitches with the front and back feet, leans with the sides and leaves room for the longest step. The head and tail keep moving while the animal waits.

To add another trail, edit the arrays in `src/fauna.js`. Each entry specifies the centre X and Z, radii rx and rz, start angle in radians, direction (+1 or −1), scale and five colours. Allow room for the whole animal to turn. Each trail checks the terrain at startup or when the player edits nearby. The scene exposes the animals by name. For instance, inside `myGame` try `scene.getObjectByName('Lagoon sauropod 2')` to find the calf. Check that the object exists and is visible before using its position in a game rule.

### How the weather works

The sky and weather draw on [Weather Study](https://github.com/Ahmet-Dedeler/weather-study), a separate MIT-licensed project. [The license](src/weather-study/LICENSE) is included in the source kit and the HTML. The engine, types, original demo presets and procedural cloud shader are in `src/weather-study`. This preview uses the synthetic demo data and generates all noise locally. No Rockstar source, artwork, game files or proprietary weather tables are needed. No Afterlight code or assets were copied into the new lighting pass.

- `weather.js` runs two instances of the weather engine and blends conditions using the player's distance from a moving storm. `sky.js` updates the sun, moon, sky colours, fog, indirect fill, shadows and a shared cloud image. The cloud shader integrates light through 3D noise along each sky ray.
- `lens.js` adjusts exposure, rolls off bright highlights and scatters sunlight in screen space. Sun shafts use visible depth and sky brightness. They can disappear when the sun moves out of view. Eco bypasses this pass and the water reflection.
- `surface.js`, `flora.js`, `canopy.js` and `world.js` use the same storm position for wet ground, lighting and ripples. Cloud shadows are an approximation. Ground wetness follows the current storm footprint.
- `rain.js` draws a distant rain curtain, near drops and branching bolts. `audio.js` synthesises weather sounds and delays thunder by distance. The effect works best with stereo headphones.
- The previous sky texture remains in the source kit for reference. It is no longer bundled into the game.
