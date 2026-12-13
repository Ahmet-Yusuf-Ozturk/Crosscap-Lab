# Crosscap Lab

![Crosscap Lab preview](assets/preview.gif)

Open [Crosscap-Lab.html](Crosscap-Lab.html) in a modern browser. It contains the whole demo and can be copied to another computer. For development, open [index.html](index.html) alongside the source files. No package installation, account or network connection is required. Only the literature links go online.

## First demonstration

Choose **File → Mixed example** and press **Play** to see a complete two-step sequence. To set up a similar demonstration yourself, follow these steps.

1. Open **Edit surface → Mixed disk → Done**. The disk contains three crosscaps, one inner boundary and two punctures. The outer rim is always present. This gives $N_{3,2}$ with two punctures.
2. Select an arc, then **Crosscap slide → Pick pair**. Click c₁ first and c₃ second. The first target is the core to slide. Turn on **Move support** to see the chosen region. Press **Play** or drag the timeline.
3. Choose **Add step → Puncture half twist**. The second step exchanges p₁ and p₂. Each step stores its own ordered targets. Click a step to edit it. The sequence plays left to right.
4. Try **File → Open project** with [mixed-example.json](mixed-example.json) for a prepared version of this example. Its arc crosses c₁. In the displayed basis, the outer-boundary closure has coordinates $(1,2,2,0,0,1)$ and its image has coordinates $(3,2,2,0,1,0)$.

## Orientable and nonorientable views

The two buttons in the header change the surface used for drawing, target selection, playback, the homology basis and export. Choose **Orientable → Edit surface → Handle** and click the midpoint of a pair of purple rims. Move the rims separately. Resize or remove them as a pair. Repeat to increase the genus, or select **Genus two**. **File → One-holed torus** loads a through-arc and a meridian twist.

The two equal rims of each handle are glued by identifying the offset $(x,y)$ on the first rim with $(x,-y)$ on its partner. This reverses the circle orientation and preserves the orientation of the surface. Each pair increases the orientable genus by one. The fixed outer boundary and all genuine inner boundaries still count toward $b$ in $S_{g,b}$. For a nonorientable surface, an existing crosscap together with a handle can be replaced by three crosscaps. A handle alone gives a different surface from two crosscaps. See [Gallier and Xu, chapter 6](https://www.cis.upenn.edu/~jean/surfclassif-root.pdf#page=108).

**Nonorientable** restores the saved crosscaps. Each view remembers its own seams, active paths and move sequence. Punctures and inner boundaries carry over when the layouts fit. A placement over a saved rim makes the layouts independent to preserve both drawings. Changing the geometry can invalidate a path or move. The editor then offers compatible paths and operations. Save each view separately to keep it after closing the tab.

## Exploring a surface in 3D

Choose **File → One-holed torus** or **File → Genus two**. Drag to orbit, Shift-drag to pan and use the wheel, a pinch or the zoom buttons to change scale. Click the zoom percentage to reset. Focus the surface for arrow-key rotation, +/− zoom and Home to reset. Switch between **Disk** and **3D** during playback. The editor temporarily returns to the disk to let you draw, position features or pick targets.

Dashed orange indicates strands occluded by the surface. Turn off **Show hidden strands** for a strictly visible path. Gray dashes mark the original path. A projected crossing can disappear when you rotate the camera.

**Closed 3D** fills the outer rim and all inner boundaries while preserving genus. A disk becomes a sphere. A one-holed torus becomes a torus. The renderer glues in actual surface triangles, so the underside is visible when you rotate. Punctures remain marked points. Endpoints on former rims become marked endpoints in the filled surface. The original disk remains editable and all three views share the same clock. The homology panel, word reductions and tightening use the surface with boundary. A map that becomes trivial after filling can still move the displayed path.

[geometry3d.js](geometry3d.js) triangulates the disk with the actual boundary holes and one opening at each handle foot. An annular neighborhood of each paired rim lifts along a curved collar to half of a tube. The halves share the same ring at the crown. Their angular coordinates incorporate the reflection specified by the disk gluing, including for tilted pairs. The path lift samples the interior of segments as they enter a collar. Orange arcs therefore continue over the handle without a connecting chord through the air.

[render3d.js](render3d.js) uses an orthographic camera, a shaded triangle mesh and a depth buffer to split linework into visible and hidden spans. The static layer is cached while the mapping class acts on the path. This renderer runs offline without a graphics library. Punctures are marked points. Genuine boundary components are open in the mesh. Handle heights may increase to separate tubes. A warning appears if their clearance cannot be established. In this case, reposition the paired rims. The disk remains the reference for all calculations.

## Shortening mapping class words

**Use relations** is on by default. Keep editing the original sequence. The panel below it gives the equivalent playback sequence and names the relations used. Turn the switch off to inspect the original motion. Equal mapping classes can have different representatives and intermediate animations. The reducer preserves the class relative to the original boundaries. It uses local identities and a bounded braid search. It cannot detect every equality or guarantee a shortest word.

**File → Lantern relation** loads a four-holed sphere. In the displayed left-to-right playback convention, the standard horizontal layout has

$$D_{23}\;D_{13}\;D_{12} = R_{\partial}\;R_{b_1}\;R_{b_2}\;R_{b_3}.$$

The demo follows the three pair twists with four inverse boundary twists. The seven moves cancel. Select **Play original** to inspect all seven. The connector from 1 to 3 passes below 2. Reversing the side changes the order. Recognition is restricted to the whole disk with exactly three inner holes or marked points, on a horizontal row or with three unobstructed sides of a triangle. Each inner hole replaced by a point contributes no peripheral twist. The outer twist is retained.

| Relation | Checked configuration |
| --- | --- |
| Inverse cancellation and commutation | Matching generators, boundary collars or disjoint supports established from the diagram |
| Half-twist square | Two exchanges on the same puncture pair equal the pair twist |
| Braid relation | Adjacent exchanges on a horizontal row of punctures, or meridian and longitude twists of one handle |
| Three-strand full twist | On the three-puncture disk, three repetitions of the left and right exchanges give the outer twist |
| Two-chain relation | On a one-holed torus with no other marks, six repetitions of A then B give the outer twist |
| Crosscap identities | On a fixed pair use the exchange and twist normal form. On the one-holed Klein bottle, two transpositions give the outer twist |

The implementation follows the braid and twist relations in Farb and Margalit, [§3.5](https://euclid.nmu.edu/~joshthom/teaching/ma589/farbmarg.pdf#page=95), [Proposition 4.12](https://euclid.nmu.edu/~joshthom/teaching/ma589/farbmarg.pdf#page=124) and [Proposition 5.1](https://euclid.nmu.edu/~joshthom/teaching/ma589/farbmarg.pdf#page=134). For the slide convention see [Szepietowski, §2.2](https://arxiv.org/pdf/1006.5410#page=4). Boundary powers are tracked explicitly. The reducer never infers equality from the homology action alone.

## Comparing representatives

If the last few turns still overlap, look for **Space strands** at the end of a move. It shows a static layout when the engine has found a shorter path with matching reduced crossings but cannot verify the full motion to that layout. **Show animated path** returns to the continuous slide. Resuming playback always uses the animated path. Saving a project remembers which layout was visible.

To try an eighth move, open **File → Long braid**, select step six and choose **Add step** to copy its inverse pair twist. Scrub to the end and choose **Space strands**. In this example the comparison is about 47% shorter in the flat disk. The motion to that particular layout exceeds the animation budget.

**File → Long braid** opens after move five of seven alternating half twists and inverse pair twists. Reset to watch from the beginning. For four or more playback moves on different supports the editor enables **Tighten after each move** by default. A single support can combine powers directly. On long words the engine reuses the settled input instead of tracing the entire unreduced trajectory for each comparison. The percentage measures the local change from the current mapped path. The first two moves retain the raw comparison for the short example.

Playback reuses accepted slides when the diagram and mapped vertices are unchanged. Between charts, redundant samples can be compressed in empty strips. For a dense braid, the moving preview samples at a coarser resolution. Completed maps, the inputs to later moves and exports use the full computation. When global strand spacing cannot be animated safely, the player tries local shortening. It keeps the mapped path if neither succeeds. A sequence with genuine growth can exceed even the tracing budget. The display then stops at a previously resolved frame.

Choose **File → Arc comparison** for the left divider under $H_{1,2}$ followed by $D_{2,3}^{-1}$. Choose **Replay tightening** to inspect the final slide again. The purple marks under the timeline show when the representative changes. Use the speed control or scrub in either direction.

In **Arc comparison**, **Tightened** first plays the complete **As mapped** sequence. At 7 seconds the dashed teal loop is a temporary cut with four strand ends on its lips. The cut closes at 10 seconds. From 10 to 12 seconds the arc slides into its shorter layout. Its length falls from 14.45 to 8.84 in flat unit-disk coordinates. This comparison excludes jumps across identified rims and uses the same metric in all views. With **Tighten after each move** enabled, each accepted layout becomes the input to the next generator. The same example then lasts 14 seconds. In both modes a crosscap slide finishes both phases before tightening.

[tighten.js](tighten.js) divides the disk into convex cells with marked centers as vertices. For each strand it records oriented edge crossings, cancels successive inverse crossings, spaces the remaining crossings in their original transverse order and rounds corners. A closed loop within the disk uses cyclic reduction. If evenly spaced lanes fail in a narrow passage, a second attempt rounds a simplified version of the sampled path. The use of edge crossings is inspired by [normal curves](https://link.springer.com/article/10.1365/s13291-022-00265-5#Sec2).

Completed layouts must be shorter, pass obstacle and seam validation, avoid self-intersections in the candidate and reproduce the reduced crossing sequence. The playback view also checks the available homology class. [morph.js](morph.js) aligns corresponding crossings, removes bends across empty triangles and checks the motion of segments between matched paths. [timeline.js](timeline.js) inserts a two-second slide only when a transition was found. A dense or ambiguous input can retain the direct image. Tightening can extend outside the support and need not minimize the length at every instant. This numerical procedure provides no guarantee of uniqueness, global length minimization or minimal intersections.

### Three-braid experiment

Open **File → Three punctures** and play the two exchanges. Click **Three-braid type** for the matrix and stretch factor. Turn off **Inverse** on step two, then remove the step. This compares all three types using the framework of [Farb and Margalit, chapters 9 and 13](https://doi.org/10.1515/9781400839049).

| Steps in playback order | Absolute trace | Type modulo boundary twists |
| --- | --- | --- |
| Left half twist, inverse right half twist | 3 | Pseudo-Anosov with stretch factor approximately 2.618034 |
| Left half twist, right half twist | 1 | Periodic |
| Left half twist alone | 2 | Reducible |

For this calculation the outer boundary becomes a marked point on a four-punctured sphere. The arithmetic uses the three-strand braid quotient by its center. The animation still fixes the entire boundary. In particular, periodicity here means that a power is a boundary twist, possibly trivial. See [Kin, Nakamura and Ogawa, §3.2](https://www.jstage.jst.go.jp/article/jmath/75/1/75_195/_pdf#page=14).

The left and right half twists act by the matrices $A=\left(\begin{smallmatrix}1&1\\0&1\end{smallmatrix}\right)$ and $B=\left(\begin{smallmatrix}1&0\\-1&1\end{smallmatrix}\right)$. The product acts on columns in playback order, with later matrices on the left. Both scalar matrices $\pm I$ represent the identity in the quotient. The test is available only for three horizontally aligned punctures without additional inner features and moves on adjacent pairs. These matrices are distinct from the ordinary homology action shown in the **Homology** panel.

## Build your own surface

In **Edit surface**, start with **Blank disk** or change the current disk. Pick a tool and click the disk, or drag it from the palette. Drag placed objects to move them. Click an object or its label in the list to change its coordinates and radius or to remove it. Use **Undo**, **Redo** and **Cancel** while editing. Choose **Done** to apply the changes. The editor regenerates compatible examples and drops moves whose targets disappeared.

| Object | Geometry | Allowed endpoint or move |
| --- | --- | --- |
| Outer rim | Unit circle fixed pointwise | Arc endpoint |
| Boundary | Removed open disk with its rim fixed pointwise | Arc endpoint |
| Puncture | Removed point, drawn as a dot | Ideal arc endpoint, half twist |
| Crosscap | Removed disk with antipodal rim identification | Continue across the seam, use in a transposition, twist or slide |
| Handle | Two removed disks with oppositely oriented rims glued together | Enter one rim and continue at the matching marker on its partner |

Select **Arc** or **Curve**, then **Draw**. Click successive vertices. Clicking into a crosscap ends the current piece at the first rim intersection. Continue from the opposite orange point. Finish an arc on a boundary or at a puncture. Click the start of a curve to close it. Drawing may produce self-intersections. The preset list retains compatible custom paths for the current browser session.

**File → Save project** keeps the disk, active source path, steps, tightening settings, 3D camera and timeline position in a local JSON file. The original `time` field stays on the raw clock. The optional `display.time` field includes the additional slide time. **Export SVG** saves the full disk diagram independently of zoom. In 3D, **Export 3D view (PNG)** saves the current camera view. The editor does not upload data.

## Examples on the one-holed Klein bottle

1. Select **Arc → Between crosscaps**, choose **Crosscap slide** and press **Play**. The first five seconds show a twist along the dashed loop $\alpha$. The next five show an exchange. The orange arc starts at $p$ and ends at $q$. Compare it with the dashed gray original. [See the completed slide](slide.svg).
2. Pause and drag the timeline. The points on opposite sides of each inner rim represent the same surface point. When several strands meet a rim, matching numbers help track the pairs. Numbers are omitted when they would overlap.
3. Click **Add step** to append a second slide. Turn on **Inverse** for that step. Play to the end to recover the input. Use the circular reset control to watch the entire sequence from the beginning. The controls edit the selected step, and the chips give playback order from left to right.
4. Turn **Inverse** off and compare two slides with two transpositions. Both give a boundary twist. Open **Homology** to see why homology alone cannot detect this motion.
5. For a one-sided example, choose **Curve → One-sided loop** and one slide. The class $(1,0)$ becomes $(-1,0)$ in the fixed core basis.

## Surface and conventions

Every illustration starts from a disk with a fixed outer boundary. In $N_{g,b}$, $g$ counts crosscaps and $b$ counts boundary components including the outer rim. The program displays the number of punctures separately. In $S_{g,b}$, $g$ counts pairs of handle rims. Attaching a disk along a boundary changes the surface. A map fixing that boundary pointwise extends by the identity over the attached disk. Distinct mapping classes can have the same image after capping. The editor keeps all illustrations in the bounded model.

The reference pair forms a one-holed Klein bottle $N_{2,1}$. Its maps can act locally within a higher-genus disk. The second index in [Yurttaş, §1](https://doi.org/10.3390/math10091476) counts punctures with one boundary understood. The notation here follows [Szepietowski, §§2–2.2](https://arxiv.org/pdf/1006.5410#page=3), where the second index counts boundary components.

| Control | Implemented map |
| --- | --- |
| Crosscap transposition $U$ | Rotate the inner disk counterclockwise by $\pi$ and taper this rotation to zero at the outer boundary. |
| Dehn twist $T$ | Make a full twist in an annulus about the two-sided curve $\alpha$ through both seams. The formula below fixes its local sign. |
| Crosscap slide $Y$ | Apply $T$ first, then $U$. With this convention $Y=U\circ T$ reverses the first selected core class. The inverse applies $U^{-1}$ and then $T^{-1}$. |
| Puncture half twist $H$ | Exchange two punctures counterclockwise by a tapered half turn. Ideal endpoints move with their punctures. |
| Meridian twist $A$ | Twist in a collar of the selected rim. Both rim choices give the same mapping class on this handle. |
| Longitude twist $B$ | Twist in the band about the chosen connector between the identified rims. The paired ends close up to a loop. |
| Dehn twist around a pair $D$ | Twist once around two inner boundaries, two punctures, or one of each. Keep the inner disk fixed during the temporary cut. On a puncture pair the completed map equals $H^2$. |
| Boundary twist $R$ | Twist in a collar of the outer boundary or a selected inner boundary, fixing that rim pointwise. |

Targets refer to fixed positions in the **starting diagram**. During an exchange the labels follow the moving rims or punctures. The rim labels alone do not describe the images of core curves after a twist. Swapping the target order replaces $T$ by $T^{-1}$ and changes which core slides under $Y$. The choice of order leaves $U$ and $H$ unchanged.

### Choosing a support

Two IDs alone need not specify a unique mapping class on a larger surface. The program chooses one embedded connecting arc, visible through the **Move support** overlay. The arc follows the line of centers and bends around intervening objects in disjoint buffered neighborhoods. A tie on the line uses the feature IDs to choose a side. When you move a feature across the line the chosen route can change. Other routes, including those winding around a puncture, may give different mapping classes.

[disk.js](disk.js) maps a reference disk to a neighborhood of this arc. In coordinates aligned with the target pair, the longitudinal coordinate is piecewise linear. Transverse columns follow the connecting arc and adapt to available clearance. The coordinate change restricts to a similarity on each crosscap disk, so paired antipodes remain paired. The map in this neighborhood is the conjugate of the reference map by the coordinate change. The complement stays fixed. Puncture exchanges use the same construction with marked centers and no seam identifications.

### Geometry

Work in Cartesian coordinates with $y$ up. In the reference disk the hole centers are $(\pm d,0)$ with $d=0.365$. Both radii are $r=0.17$. The rendering projects the disk to an oval. Drawing input uses the inverse projection.

Let $s(x)=3x^2-2x^3$ after clipping $x$ to $[0,1]$. A point of radius $\rho$ rotates under $U$ by

$$
\pi\left(1-s\left(\frac{\rho-0.62}{1-0.62}\right)\right).
$$

For the twist, take $|t|\le 0.11$ and $0\le u\le\pi$. The top half of the annulus has coordinates

$$
F(u,t)=\left(-(d-t)\cos u,\ \sqrt{r^2-t^2}+(d-t)\sin u\right).
$$

Use $F(u+\pi,t)=-F(u,-t)$ for the bottom half. At each seam the two planar representatives of the end of a half-annulus are antipodes. Bisection recovers the transverse coordinate because the arcs are nested for this width. The twist sends

$$
(u,t)\longmapsto \left(u-2\pi s\left(\frac{t+0.11}{0.22}\right), t\right)
$$

and fixes everything outside the band. The entire band is in the rigid part of $U$, which acts there by $(u,t)\mapsto(u+\pi,-t)$. Thus $UTU^{-1}=T^{-1}$ and $Y^2=U^2$. This last map is a full twist in the boundary collar.

For consecutive moves on the same unordered pair, the engine reduces the completed prefix to $U^k T^j$. Appending a signed exchange changes $k$ by its sign. Appending a signed twist changes $j$ by its sign times $(-1)^k$. Each frame starts from the path entering this group of moves. Adaptive subdivision separates pieces at seams and at the temporary cut. When the pair changes, the engine samples the completed image in the common disk, joins adjacent pieces that now meet, matches antipodes, then enters the next local chart.

### Motion and measurements

[physics.js](physics.js) solves a damped chain of 49 angular displacements with a driven inner endpoint and fixed outer endpoint. The solver samples 960 semi-implicit Euler steps, stores 241 frames and smoothly settles onto the prescribed shear. The two lips of the twist cut move oppositely, through a relative full turn. A nontrivial mapping class cannot arise by isotopy from the identity on a fixed marked surface. Intermediate frames therefore use a moving pair of holes or an open cut. The mesh is a reference grid.

For the two counterclockwise cores, the columns of the following matrices give the images of the basis vectors in integral homology.

$$
U_*=\begin{pmatrix}0&1\\1&0\end{pmatrix},\quad
T_*=\begin{pmatrix}0&1\\-1&2\end{pmatrix},\quad
Y_*=\begin{pmatrix}-1&2\\0&1\end{pmatrix}.
$$

The **Homology** panel shows the full sequence. The basis follows feature order, using counterclockwise cores for crosscaps and counterclockwise peripheral loops for inner boundaries and punctures. A half twist permutes two puncture coordinates. For each handle, the first rim contributes the counterclockwise meridian α, and the second contributes the longitude β oriented along the reference connector from the first rim to its mate. On the one-holed torus $A$ sends β to β − α and fixes α. The map $B$ sends α to α + β and fixes β. Other handles' connectors can intersect a support, so the engine accounts for their algebraic crossings.

For an arc with both ends on the outer rim, the program closes it counterclockwise along the rim from $q$ to $p$. That return path stays fixed. Other arcs have no assigned absolute class, so the panel shows only the matrix. For a closed curve or an outer-to-outer arc, the engine checks the measured image against the predicted homology at pair changes and at the final time. Agreement is necessary but cannot certify isotopy. A full puncture twist is one example with trivial homology action.

## JavaScript SDK

Copy [crosscap-sdk.js](crosscap-sdk.js) into a site and load it with `<script src="./crosscap-sdk.js"></script>`. The global `CrosscapLab` is the same API as the Node module in this example. No DOM is needed to calculate paths or create SVG.

~~~js
const Lab = require("./crosscap-sdk.js");
let disk = Lab.base();
disk = Lab.add(disk, "crosscap", 0, 0.55);
disk = Lab.add(disk, "boundary", 0.1, -0.46, 0.1);
disk = Lab.add(disk, "puncture", -0.44, 0.46);
disk = Lab.add(disk, "puncture", 0.49, 0.44);
const path = { kind: "arc", ...Lab.presets(disk).arc[0] };
const moves = [
  { op: "Y", pair: ["c1", "c3"] },
  { op: "H", pair: ["p1", "p2"] }
];
const plan = Lab.compile(disk, moves, path);
const result = plan.frame();
const svg = Lab.svg(result, { kind: path.kind, support: true });
console.log(plan.duration, plan.matrix, result.lines.length);
require("node:fs").writeFileSync("example.svg", svg);
~~~

Use `[]` for a blank disk. A feature has `{id, type, x, y, r}` in unit-disk coordinates. The minimum nonzero radius is 0.035. Leave a gap of 0.035 to the outer boundary and 0.045 between features. A puncture has radius zero. These are numerical and visual conventions of the editor.

| API | Purpose |
| --- | --- |
| `add(features, type, x, y, radius?)` | Return a new list with a generated ID. Use `crosscap`, `puncture` or `boundary`. |
| `addHandle(features, x, y, radius?, spacing?)` | Add two reciprocal `handle` entries with `mate` IDs centered about the given midpoint. Radius defaults to 0.09 and center spacing to four radii. |
| `check(features)` | Validate IDs, types, sizes and clearances. Invalid input throws an error. |
| `presets(features)` | Return validated lists of examples under `arc` and `curve`. |
| `next(kind, pieces, point, features)` | Process one click. Start with `pieces = []`. Use the returned `pieces`, `done` and optional `error`. |
| `validate(kind, pieces, features)` | Return an empty string for a valid path or an explanatory message. |
| `chart(features, pair, op?)` | Inspect the support with `toLocal(point)`, `toWorld(point)` and the number of detours. Specify `"A"` for the meridian collar. A handle otherwise defaults to the longitude chart. |
| `sew(features, lines)` | Match neighboring pieces at a completed seam within numerical tolerance. |
| `tighten.arrange(features, lines, kind)` | Attempt a shorter layout of a completed path. Return `lines`, `changed`, `before` and `after`. |
| `tighten.view(plan, features, moves, kind)` | Original immediate tightening API on the raw clock, retained for older callers. |
| `morph.plan(features, rawLines, targetLines, kind)` | Return a function of progress between 0 and 1, or `null` if no acceptable transition was found. |
| `timeline.create(plan, features, moves, kind, {onlyEnd:true})` | Build the default player. Use `onlyEnd:false` to tighten at each eligible move. Inspect `phases` or use `frame(t)`, `toRaw(t)` and `fromRaw(t, settled)`. Each time unit is five seconds. |
| `geometry3d.build(features, {closed:true})` | Return a capped orientable triangle mesh, normals, boundaries, warnings and the functions `lift(p)` and `path(line)`. Omit the option to keep boundaries open. |
| `reduce(features, moves)` | Return `{moves, rules}` for playback. Call `compile` on these moves to use the reduced word. |
| `words.example()` | Return the seven-move lantern project. Boundary twists use a single target, such as `{op:"R", pair:["outer"]}` or `{op:"R-", pair:["b1"]}`. |
| `render3d.create(canvas)` | Create a renderer in a browser. Call `draw(features,frame,options,camera)` and supply a new feature array after a geometry edit. |
| `compile(features, moves, path)` | Produce a reusable plan with `steps`, `duration`, `frame(t)`, `matrix` and input `coordinates`. |
| `coordinates(features, pieces, kind)` | Measure the class of a completed path when defined. Returns `null` for arcs outside the closure convention. |
| `svg(frame, options)` | Return a standalone SVG string. Options include `kind`, `mesh`, `labels`, `support` and `title`. |
| `readProject(jsonText)` | Validate the version 1 project and timeline range. Reduced and per-move playback frames are sampled when the editor rebuilds their schedule. |
| `example()` | Return a fresh copy of the built-in two-step example. |
| `threeBraid.example()` | Return the three-puncture project. |
| `threeBraid.classify(features, moves)` | Compute the supported braid type, lift matrix, trace and stretch factor. Unsupported inputs return `null`. |

A source path has `{kind, pieces}`. Each piece is an ordered array of `{x,y}` points. Consecutive pieces meet at antipodal representatives of a crosscap or reflected offsets on paired rims. Use `U`, `T`, `Y`, `H`, `D`, `A`, `B` or `R` as operation codes, with a trailing minus for an inverse. Use both IDs of one handle for `A` and `B` and a single boundary ID for `R`. The legacy project flag `planar: true` denotes the orientable editor, including handles. The editor accepts one seam model per project. Time is measured in elementary phases. A slide takes two phases. For continuous playback call `plan.frame(t)` between zero and `plan.duration`. Omitting time gives the completed map. The rendered polylines are available in `frame.lines`. Compose moves in the plan to retain seam information and avoid repeated resampling.

~~~js
const torus = Lab.addHandle([], 0, 0, 0.14, 0.78);
const curves = Lab.presets(torus).curve;
const longitude = { kind: "curve", ...curves.find(c => c.name.startsWith("Longitude")) };
const twists = [{ op: "A", pair: torus.map(rim => rim.id) }];
const action = Lab.compile(torus, twists, longitude);
const display = Lab.timeline.create(action, torus, twists, "curve", {onlyEnd:true});
const final = display.frame();
const diagram = Lab.svg(final, { kind: "curve", labels: true, tidy: final.tidy });
const mesh = Lab.geometry3d.build(torus);
const paths3d = final.lines.map(line => mesh.path(line));
// In a browser, use a canvas with a CSS width and height.
// const view = Lab.render3d.create(canvas);
// view.draw(torus, final, {kind:"curve", labels:true, mesh:true, xray:true});
~~~

## Development

Use Node.js 20 or later. Rebuild both portable files after editing the source, then run the tests.

~~~sh
npm run build
npm test
~~~

The drawing logic lives in [draw.js](draw.js), the reference maps in [engine.js](engine.js), homology in [homology.js](homology.js), the SVG renderer in [scene.js](scene.js), and the editor in [app.js](app.js).

## Scope

The editor displays one path at a time, supports up to 100 features subject to spacing, and accepts sequences of up to 12 moves. Project files are limited to 2 MB. Dense sequences on overlapping supports can exceed the sampling budget sooner. Spread out the features or use a shorter sequence if this happens. Near-tangencies and tightly spaced strands are numerically sensitive.

The visualizer uses specific representatives and selects the twist curve and connecting route automatically. It does not implement a full generating set for arbitrary genus, general homotopy search, certification of simplicity or isotopy, minimal intersection computation or generalized Dynnikov coordinates.

