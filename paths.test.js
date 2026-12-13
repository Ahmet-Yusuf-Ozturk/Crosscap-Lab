const test = require("node:test");
const assert = require("node:assert/strict");
const Surface = require("./engine.js");
const Pen = require("./draw.js");
const Paths = require("./paths.js");
const { coordinates } = require("./homology.js");

const original = Surface.centers.map((x, i) =>
  ({ id: "c" + (i + 1), type: "crosscap", x, y: 0, r: Surface.r }));
const caps = [
  { id: "c8", type: "crosscap", x: -0.37, y: -0.18, r: 0.11 },
  { id: "c13", type: "crosscap", x: 0.31, y: 0.15, r: 0.15 }
];
const hole = { id: "b1", type: "boundary", x: 0.47, y: -0.44, r: 0.09 };
const puncture = { id: "p2", type: "puncture", x: -0.2, y: 0.57, r: 0 };

function checked(features) {
  const result = Paths.presets(features);
  for (const kind of ["arc", "curve"]) {
    const list = result[kind];
    assert.ok(list.length && list.length <= 12);
    assert.equal(new Set(list.map(p => p.name)).size, list.length);
    for (const { name, pieces } of list) {
      assert.ok(name.length);
      assert.equal(Pen.validate(kind, pieces, features), "", name);
    }
  }
  return result;
}

test("original disk examples retain their names, geometry and order", () => {
  assert.deepEqual(checked(original), Surface.presets);
  assert.deepEqual(checked(original.slice().reverse()), Surface.presets);
});

test("a puncture on the divider removes only obstructed original examples", () => {
  const features = [...original, { ...puncture, x: 0, y: 0 }];
  const paths = checked(features);
  for (const kind of ["arc", "curve"]) {
    const valid = Surface.presets[kind].filter(p => !Pen.validate(kind, p.pieces, features));
    assert.deepEqual(paths[kind].slice(0, valid.length), valid);
  }
  assert.ok(!paths.arc.some(p => p.name === "Vertical divider"));
});

test("a tilted pair of unequal crosscaps has passages and one- and two-sided examples", () => {
  const { arc, curve } = checked(caps);
  assert.equal(arc[0].pieces.length, 2);
  assert.ok(arc.some(p => p.pieces.length === 3));
  const classes = curve.map(p => coordinates(caps, p.pieces, "curve"));
  for (const pair of [[1, 0], [0, 1], [2, 0], [0, 2], [-1, -1]]) {
    assert.ok(classes.some(([a, b]) => a === pair[0] && b === pair[1]));
  }
});

test("inner anchors and a passage are offered even when features arrive out of order", () => {
  const features = [puncture, hole, ...caps];
  const { arc } = checked(features);
  assert.equal(arc[0].pieces.length, 2);
  for (const f of [puncture, hole]) {
    assert.ok(arc.some(p => Math.abs(Surface.distance(f, p.pieces[0][0]) - f.r) < 1e-9));
  }
});

test("an unmarked disk and disks without crosscaps always have both path types", () => {
  for (const features of [[], [hole], [{ ...puncture, x: 0, y: 0 }], [hole, puncture]]) {
    const { arc, curve } = checked(features);
    assert.ok(arc.every(p => p.pieces.length === 1));
    assert.ok(curve.every(p => p.pieces.length === 1));
  }
});

test("tight collars near another feature and the outer boundary still admit small loops", () => {
  const features = [{ ...caps[0], x: 0.875, y: 0 }, { ...hole, x: 0.66, y: 0 }];
  const { curve } = checked(features);
  assert.ok(curve.some(p => coordinates(features, p.pieces, "curve")[0] === 1));
  assert.ok(curve.some(p => coordinates(features, p.pieces, "curve")[1] === 1));
});

test("crowded layouts produce bounded, reproducible menus without changing the input", () => {
  const features = Object.freeze(Array.from({ length: 20 }, (_, i) => Object.freeze({
    id: "c" + (i + 1), type: "crosscap", r: 0.11,
    x: (i % 5 - 2) * 0.29, y: (Math.floor(i / 5) - 1.5) * 0.29
  })));
  const result = checked(features);
  assert.equal(result.curve.length, 12);
  assert.deepEqual(Paths.presets(features), result);
});
