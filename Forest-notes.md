# How to draw a whole forest

These notes describe the earlier Forests edition. Vista retains its High preset. See [README.md](README.md) for the new controls and Ultra preset.

The most useful idea in the [forest rendering video](https://www.youtube.com/watch?v=jUcoVWxfw4s&t=355s) is to change what you draw as a tree gets smaller on screen. Up close, the player can see the bark, individual branches and gaps between leaves. On the far side of a valley, the player sees a ragged green line against the sky, patches of light and dark, and clearings.

## What the ten-million-tree demonstration shows

PredCaliber is discussing Toni Macaroni’s **Chlorophyll** engine. I checked the narration against selected frames and diagrams. The video gives a useful description of the design. The internal implementation and precise performance costs remain unverified.

- [1:33–2:10 • Which scene?](https://www.youtube.com/watch?v=jUcoVWxfw4s&t=93s) The quoted figure of around 130 FPS at 1440p on an RTX 3080 refers to an earlier, smaller scene. The ten-million-tree demonstration spans about 15 square kilometres. Counting trees across the scene tells us very little about the number of branches rendered in any one frame. See also [Toni’s large-scale test](https://www.youtube.com/watch?v=VC_NUxbeA0E) and [the earlier showcase](https://www.youtube.com/watch?v=uR5EvBWxN14).
- [4:49 • Leaves](https://www.youtube.com/watch?v=jUcoVWxfw4s&t=289s) A common trick is to paint several leaves on a transparent rectangle. Each rectangle has few triangles, but many overlapping rectangles can make the graphics card process the same pixel repeatedly. This is called overdraw. Counting triangles alone misses that cost.
- [5:55 • Branches](https://www.youtube.com/watch?v=jUcoVWxfw4s&t=355s) Nearby geometry is organised into clusters. Grouping small parts lets an engine spend its work where it can make a visible difference. A comparison with Nanite explains the idea. It does not establish that the demo uses Unreal Engine.
- [6:23 • Crowns](https://www.youtube.com/watch?v=jUcoVWxfw4s&t=383s) At a greater distance the explanation shifts to voxels, small cells in three dimensions. A volume can retain a crown’s depth and irregular outline from different directions, even when individual leaves are too small to see.
- [7:00 • Hillsides](https://www.youtube.com/watch?v=jUcoVWxfw4s&t=420s) Entire stands eventually become a simpler forest representation. That allows a far hillside to keep its tree line without tracking every distant tree individually. [The tile diagram](https://www.youtube.com/watch?v=jUcoVWxfw4s&t=462s) shows how the engine can bring in finer information as the camera travels.
- [8:16 • Lighting](https://www.youtube.com/watch?v=jUcoVWxfw4s&t=496s) The video describes combining lighting information from the current view with a coarser 3D representation of the world. That helps explain the depth of the forest and the soft light under the canopy. Tree count alone cannot give that appearance.

## What Fernfall does

This edition applies the idea of grouping distant trees to an offline Three.js and WebGL 2 game. All forest code and shapes are generated locally for Fernfall. Chlorophyll’s renderer, assets, volumetric tree system and indirect lighting are outside this build.

| Feature on PC High | Earlier Horizons | Forests |
| --- | ---: | ---: |
| Furthest extent of detailed trees | 88 m | 174 m |
| Furthest extent of individual tree models | 535 m | 656 m |
| Grouped woodland | None | Blends in from 394 m, reaches the horizon |
| Terrain view distance | 1,536 m | 3,200 m |

**Close up.** The detailed tree and the simpler tree have the same trunk position, height scale, rotation and colour variation. Both stay at full size. The shader changes their opacity in opposite directions, after cutting leaf shapes out of the texture. Trees in the same row start that change at slightly different distances. A pine at the test origin blends from about 111 to 174 m. The smaller model has its own branches and crown shape. Pine bark and fine sprays of needles add detail nearby.

**Farther out.** Small groups of three overlapping crowns share one 30-triangle shape. The graphics card draws many copies of it in a single batch per terrain tile, a technique called instancing. Each group has a stable place in the world. Slope, temperature, forest cover and moisture influence placement and appearance. The groups follow the triangles under them as the terrain changes detail. Grouped woodland fades into the haze over the final 15% of the view.

**What can still show.** The distant groups suggest forest cover and do not line up tree for tree with the individual models. As the view changes you can still see differences in outline and density. Blending overlapping leaves can change brightness. Small ground plants still use their own short transition. Fast travel can pause briefly while new terrain and vegetation are generated.

For a quick comparison, set **Graphics → High**, press **M** and visit **Glacier peaks**. Then choose **Pine valley** and fly toward the trees. Watch the outline of one pine while it changes detail. [Checks.md](Checks.md) explains how to compare Forests and Vista on the same route.
