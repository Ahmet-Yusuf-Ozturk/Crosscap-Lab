const test = require("node:test");
const assert = require("node:assert/strict");
const Surface = require("./engine.js");
const { matrix, coordinates } = require("./homology.js");

const features = [
  { id: "b1", type: "boundary", x: -0.25, y: -0.46, r: 0.12 },
  { id: "c3", type: "crosscap", x: 0.45, y: -0.45, r: 0.09 },
  { id: "p1", type: "puncture", x: 0.21, y: 0.51, r: 0 },
  { id: "c1", type: "crosscap", x: 0.21, y: 0.36, r: 0.14 },
  { id: "c2", type: "crosscap", x: -0.42, y: 0.27, r: 0.13 }
];
const move = (op, ...pair) => ({ op, pair });
const path = (center, radius, turn) => Surface.series(100, t => ({
  x: center.x + radius * Math.cos(turn * t),
  y: center.y + radius * Math.sin(turn * t)
}));

test("overlapping ordered pairs use stationary positions and leave other features fixed", () => {
  const moves = [move("U", "c1", "c2"), move("Y", "c3", "c2"), move("T-", "c1", "c3")];
  assert.deepEqual(matrix(features, moves), [
    [1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1],
    [0, 0, 1, 0, 0],
    [0, 1, 0, -2, 2],
    [0, 0, 0, 1, 0]
  ]);
  const undo = [move("T", "c1", "c3"), move("Y-", "c3", "c2"), move("U-", "c1", "c2")];
  assert.deepEqual(matrix(features, [...moves, ...undo]), matrix(features, []));
  for (const id of ["p1", "b1", "c1", "c9"]) {
    assert.throws(() => matrix(features, [move("T", "c1", id)]), RangeError);
  }
});

test("either sign of a half twist exchanges two puncture meridians", () => {
  const punctures = ["p2", "p3"].map((id, i) => ({ id, type: "puncture", x: i / 3, y: 0, r: 0 }));
  const all = [...punctures, ...features];
  const forward = move("H", "p1", "p2"), inverse = move("H-", "p1", "p2");
  const expected = matrix(all, [move("T", "c3", "c1")]);
  [expected[4], expected[0]] = [expected[0], expected[4]];
  for (const half of [forward, inverse]) {
    assert.deepEqual(matrix(all, [half, move("T", "c3", "c1")]), expected);
  }
  assert.deepEqual(matrix(all, [forward, inverse]), matrix(all, []));
  for (const id of ["p1", "c1", "b1", "p7"]) {
    assert.throws(() => matrix(all, [move("H", "p1", id)]), RangeError);
  }
});

test("the two-crosscap specialization agrees with the geometric engine", () => {
  const caps = Surface.centers.map((x, i) =>
    ({ id: "c" + (i + 1), type: "crosscap", x, y: 0, r: Surface.r }));
  const word = ["Y", "U-", "T", "Y-", "U", "T-"];
  const M = matrix(caps, word.map(op => move(op, "c1", "c2")));
  assert.deepEqual(M, Surface.matrix(word));
  for (const [kind, presets] of Object.entries(Surface.presets)) {
    for (const { pieces } of presets) {
      const [a, b] = coordinates(caps, pieces, kind);
      const image = Surface.trace(Surface.subdivide(pieces), Surface.frame(word));
      assert.deepEqual(coordinates(caps, image, kind), M.map(([x, y]) => x * a + y * b || 0));
    }
  }
});

test("half-turns at off-axis seams, full turns about punctures and inner boundaries", () => {
  const [, , p, c] = features;
  const half = path(c, c.r, Math.PI);
  assert.deepEqual(coordinates(features, [half], "curve"), [0, 0, 0, 1, 0]);
  assert.deepEqual(coordinates(features, Array(4).fill(half), "curve"), [0, 0, 0, 4, 0]);
  assert.deepEqual(coordinates(features, [path(p, 0.005, -2 * Math.PI)], "curve"), [0, 0, -1, 0, 0]);
  assert.deepEqual(coordinates(features, [path(features[0], 0.15, 2 * Math.PI)], "curve"), [1, 0, 0, 0, 0]);
  const outer = path({ x: 0, y: 0 }, 0.95, 2 * Math.PI);
  assert.deepEqual(coordinates(features, [outer], "curve"), [1, 2, 1, 2, 2]);
});

test("the CCW arc closure includes a puncture just inside the outer circle", () => {
  const a = Math.PI / 64;
  const puncture = { id: "p2", type: "puncture", x: 0.99999 * Math.cos(a), y: 0.99999 * Math.sin(a), r: 0 };
  const all = [...features, puncture];
  const p = { x: -1, y: 0 }, q = { x: 1, y: 0 };
  assert.deepEqual(coordinates(all, [[p, q]], "arc"), [0, 0, 1, 2, 2, 1]);
  assert.deepEqual(coordinates(all, [[q, p]], "arc"), [1, 2, 0, 0, 0, 0]);
  assert.equal(coordinates(all, [[p, { x: -0.25, y: -0.34 }]], "arc"), null);
  assert.equal(coordinates(all, [[puncture, q]], "arc"), null);
});
