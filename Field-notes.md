# Fernfall field notes

These are references and design ideas for a world builder. The lists below describe the games studied. They are separate from the habitats and features in any particular Fernfall build.

## What makes a journey feel natural?

Imagine leaving a palm beach and following a river inland. The water narrows, the banks turn muddy and reeds give way to a shaded forest. Above the tree line the soil thins and bare stone appears. On a warmer island the summit might stay rocky. On a colder one the same shape could hold snow.

**Give neighbouring places some shared history.** Minecraft uses a seed to produce broad, smoothly varying patterns across the world. The base terrain shapes the land and sea. Climate and terrain together influence the ecosystem. Trees, flowers and similar details come later. That separation lets a forest continue up a hill. See [Microsoft’s world generation overview](https://learn.microsoft.com/en-us/minecraft/creator/documents/world-generation?view=minecraft-bedrock-stable) and [Mojang’s terrain experiments](https://www.minecraft.net/en-us/article/new-world-generation-java-available-testing).

**Let several conditions decide.** In Java’s Overworld, a location has six inputs. Continentalness describes its place between ocean and interior. Erosion helps distinguish gentler and more rugged land. A variable called weirdness contributes to ridge and valley patterns and regional variations. Temperature and humidity guide the climate. Depth lets a cave underneath a forest have a different identity. The game selects the biome whose target ranges best fit the inputs. See the [technical explanation of biome matching](https://github.com/jacobsjo/snowcapped/wiki/Overview-of-the-Minecraft-multi-noise-system) and the [terrain parameter guide](https://minecraft.wiki/w/Continentalness).

**Check the awkward neighbours.** Mojang’s developers tried broader regions to avoid tiny unrelated patches. They used rocky summit variants in warm regions, made swamps less common in cold or dry places and tuned how valleys cross mountain ranges. Their [experimental notes](https://www.minecraft.net/en-us/article/new-world-generation-java-available-testing) also explain the tradeoff. Small patches of similar climates can make a plain dotted with woods much more interesting.

Two useful videos by Minecraft developer Henrik Kniberg are [Minecraft terrain generation in a nutshell](https://www.youtube.com/watch?v=CSa5O6knuwI) and his [1.18 development walkthrough](https://www.youtube.com/watch?v=TycBrFKEteU). Jump to [17 min 58 s for peaks and valleys](https://www.youtube.com/watch?v=TycBrFKEteU&t=1078s) or [49 min 22 s for coastlines and swamps](https://www.youtube.com/watch?v=TycBrFKEteU&t=2962s).

**Think about what the player can see from above and reach on foot.** In Path of Titans, [Gondwa](https://pathoftitans.com/blog/amargasaurus-released) connects contrasting landscapes with paths and rivers. [Riparia](https://pathoftitans.com/blog/riparia-and-tylosaurus-released/) uses high perches, channels, tunnels and natural ramps to create different routes through the same terrain. Distinctive tree silhouettes help identify an area from a distance. A useful test for an original island is to pick a landmark from the air, land on a beach and try to reach it on foot.

## Minecraft biome inventory

The reference here is **Java Edition 26.4**, released 8 December 2026. There are **68 entries** when counting The Void separately. That comprises 52 Overworld surface and water biomes, 5 underground biomes, 5 Nether biomes, 5 End biomes and one special preset biome. Bedrock uses a different set of identifiers and historical variants. The groups below are arranged for landscape design.

I checked [Mojang’s biome guide](https://help.minecraft.net/hc/en-us/articles/360046470431-Minecraft-Types-of-Biomes), the [Java and Bedrock name comparison](https://senseos.gg/guides/minecraft/minecraft-biomes/), the [26.3 Java data tally](https://mossbackstudio.com/tools/minecraft-biome-list/), and the additions in [26.3](https://www.minecraft.net/en-us/article/minecraft-java-edition-26-3) and [26.4](https://www.minecraft.net/en-us/article/minecraft-java-edition-26-4). The last release adds Ice Caves to the preceding 67 entries.

| Landscape | Count | Individual biome names |
|---|---:|---|
| Open water | 9 | Warm Ocean, Lukewarm Ocean, Deep Lukewarm Ocean, Ocean, Deep Ocean, Cold Ocean, Deep Cold Ocean, Frozen Ocean, Deep Frozen Ocean |
| Islands and shores | 4 | Mushroom Fields, Beach, Snowy Beach, Stony Shore |
| Rivers and marshes | 4 | River, Frozen River, Swamp, Mangrove Swamp |
| Open plains | 4 | Plains, Sunflower Plains, Snowy Plains, Ice Spikes |
| Broadleaf woods | 7 | Birch Forest, Old Growth Birch Forest, Forest, Flower Forest, Dark Forest, Pale Garden, Dappled Forest |
| Conifer woods | 4 | Taiga, Snowy Taiga, Old Growth Spruce Taiga, Old Growth Pine Taiga |
| Tropical woods | 3 | Jungle, Bamboo Jungle, Sparse Jungle |
| Highlands and mountain flanks | 7 | Meadow, Grove, Cherry Grove, Snowy Slopes, Windswept Forest, Windswept Hills, Windswept Gravelly Hills |
| Summits | 3 | Stony Peaks, Jagged Peaks, Frozen Peaks |
| Dry grasslands and desert | 4 | Savanna, Windswept Savanna, Savanna Plateau, Desert |
| Eroded plateaus | 3 | Badlands, Eroded Badlands, Wooded Badlands |
| Underground | 5 | Lush Caves, Dripstone Caves, Deep Dark, Sulfur Caves, Ice Caves |
| Nether | 5 | Basalt Deltas, Nether Wastes, Soul Sand Valley, Warped Forest, Crimson Forest |
| End | 5 | The End, Small End Islands, End Barrens, End Midlands, End Highlands |
| Special preset | 1 | The Void |

## Ideas for original Fernfall habitats

These are optional starting points for future maps. A single named place can span several surface materials and plant communities.

| Place | How it might form | What the player sees |
|---|---|---|
| Crescent lagoon | A low, curved barrier shelters a shallow bay | Turquoise water, pale sand and a narrow opening to the sea |
| Braided delta | A river spreads over a wet, nearly level coast | Forked channels, mud islands and reed beds |
| Fern gorge | A stream cuts a route through humid uplands | Tree ferns below rock ledges and an occasional land bridge |
| Salt basin | A hollow sits on a dry inland plain | A pale mineral rim with rusty gravel at its edges |
| Basalt headland | Steep dark cliffs meet a high-energy coast | Black beaches, isolated pillars and high landing shelves |
| Cloud forest | Moist air meets a cooler ridge | Low, dense crowns thinning into wind-shaped scrub |
| Alpine tarn | A small basin interrupts a cold mountain saddle | A clear pool, grey scree, low grass and lingering snow |

## Two different transitions to check

**Crossing a habitat boundary.** Let related plants overlap in the border area. Vary their density with moisture, height and slope. A dry grassland can lose its trees gradually as the sand takes over. A map label can still identify the most common habitat.

**Approaching a distant hill.** Move fine terrain vertices towards the coarser surface before removing the extra triangles. Blend the surface colours and normals across that change too. [Filip Strugar’s distance-based terrain method](https://doi.org/10.1080/2151237X.2009.10129287) and [NVIDIA’s geometry clipmap chapter](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry) describe related techniques for height-based terrain. A tunnel needs a separate three-dimensional representation because its floor and roof share the same horizontal coordinates.

For a future hand-drawn map, a useful separation would be broad height and moisture guides from the sketch, smaller procedural details and finally the player’s individual edits. Keeping the original sketch coordinates independent of camera position would let the same river stay in place as the player travels.
