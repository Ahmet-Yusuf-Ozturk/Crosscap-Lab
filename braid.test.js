const test = require("node:test");
const assert = require("node:assert/strict");
const Disk = require("./disk.js");
const { coordinates } = require("./homology.js");
const { point, series, distance, radius, TAU } = require("./engine.js");

const features = [
  ["puncture", -0.58, 0], ["crosscap", -0.29, 0, 0.1], ["boundary", 0, 0, 0.09],
  ["crosscap", 0.29, 0, 0.1], ["puncture", 0.58, 0], ["puncture", 0, 0.52]
].reduce((fs, args) => Disk.add(fs, ...args), []);
const [p1, c1, b1, c2, p2, p3] = features;
const move = (op, ...pair) => ({ op, pair });
const half = move("H", "p1", "p2"), undo = move("H-", "p1", "p2");
const arc = (...line) => ({ kind: "arc", pieces: [line] });
const loop = (center, size) => ({ kind: "curve", pieces: [series(48, t =>
  point(center.x + size * Math.cos(TAU * t), center.y + size * Math.sin(TAU * t)))] });
const near = (a, b) => assert.ok(distance(a, b) < 1e-8, JSON.stringify({ a, b }));
function turns(line, center) {
  let angle = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const x = a.x - center.x, y = a.y - center.y;
    const u = b.x - center.x, v = b.y - center.y;
    angle += Math.atan2(x * v - y * u, x * u + y * v);
  }
  return angle / TAU;
}

test("the SDK accepts half twists only on distinct punctures", () => {
  const path = arc(point(-1, 0), p1);
  for (const op of ["H", "H-"]) {
    for (const other of ["p1", "c1", "b1", "p7"]) {
      assert.throws(() => Disk.compile(features, [move(op, "p1", other)], path), RangeError);
    }
  }
  for (const op of ["U", "Y", "T"]) {
    assert.throws(() => Disk.compile(features, [move(op, "p1", "p2")], path), RangeError);
  }
});

test("both signs exchange arc ends along opposite routes around the stationary holes", () => {
  const path = arc(p1, point(-0.57, 0.28), point(0.57, 0.28), p2);
  for (const op of [half, undo]) {
    const run = Disk.compile(features, [op], path);
    assert.equal(run.duration, 1);
    assert.equal(run.coordinates, null);
    for (const time of [0, 0.25, 0.5, 0.75, 1]) {
      const { lines, state } = run.frame(time);
      assert.equal(lines.length, 1, "a puncture is not an antipodal seam");
      assert.equal(state.cut, false);
      const line = lines[0], a = line[0], b = line.at(-1);
      if (time === 0) { near(a, p1); near(b, p2); }
      if (time === 1) { near(a, p2); near(b, p1); }
      if (time === 0.5) assert.ok(op === half ? a.y < b.y : a.y > b.y);
      for (const p of line) {
        assert.ok(radius(p) <= 1);
        for (const f of [c1, b1, c2, p3]) assert.ok(distance(p, f) > f.r);
      }
    }
  }
});

test("inner and outer boundary anchors stay fixed throughout either half twist", () => {
  const outer = point(0, -1), inner = point(0, -b1.r);
  const path = arc(outer, inner);
  for (const op of [half, undo]) {
    const run = Disk.compile(features, [op], path);
    for (const t of [0.2, 0.5, 0.8, 1]) {
      const { lines } = run.frame(t);
      near(lines[0][0], outer);
      near(lines.at(-1).at(-1), inner);
    }
  }
});

test("a full braid is detected by a relative winding even though it acts trivially on H₁", () => {
  // The starting segment lies on a ray from p2. Its change of argument
  // after two exchanges measures the winding relative to that segment.
  const path = arc(point(-1, 0), p1);
  for (const [a, b, expected] of [
    [half, half, 1], [undo, undo, -1], [half, undo, 0], [undo, half, 0]
  ]) {
    const run = Disk.compile([p1, p2], [a, b], path);
    assert.deepEqual(run.matrix, [[1, 0], [0, 1]]);
    const line = run.frame().lines[0];
    near(line[0], point(-1, 0));
    near(line.at(-1), p1);
    assert.ok(Math.abs(turns(line, p2) - expected) < 1e-8);
    if (!expected) assert.ok(line.every(p => Math.abs(p.y) < 1e-9 && p.x <= p1.x + 1e-9));
  }
});

const mixed = [half, move("Y", "c1", "c2"), move("H-", "p2", "p3")];

test("successive puncture pairs act on fixed slots while a true boundary endpoint stays put", () => {
  const boundary = point(-b1.r, 0);
  const path = { kind: "arc", pieces: [
    [p1, point(c1.x - c1.r, 0)], [point(c1.x + c1.r, 0), boundary]
  ] };
  const run = Disk.compile(features, mixed, path);
  assert.equal(run.duration, 4);
  // Seek out of order to exercise the transition between cached charts.
  for (const [time, start] of [[4, p3], [3, p2], [1, p2], [0, p1]]) {
    const { lines, labels } = run.frame(time);
    near(lines[0][0], start);
    near(lines.at(-1).at(-1), boundary);
    if (time === 3) {
      assert.equal(labels.p2, "p1");
      assert.equal(labels.c1, "c2");
      assert.equal(labels.b1, "b1");
    }
    for (let i = 1; i < lines.length; i++) {
      const a = lines[i - 1].at(-1), b = lines[i][0];
      if (distance(a, b) < 1e-6) continue;
      assert.ok([c1, c2].some(c => Math.abs(distance(c, a) - c.r) < 1e-6 &&
        distance(b, point(2 * c.x - a.x, 2 * c.y - a.y)) < 1e-6));
    }
  }
});

test("mixed half twists and a slide realize the integral action in the supplied feature order", () => {
  // p1 → p3 → p2 → p1, c1 → −c1, c2 → 2c1 + c2, and b1 stays fixed.
  const matrix = [
    [0,  0, 0, 0, 1, 0],
    [0, -1, 0, 2, 0, 0],
    [0,  0, 1, 0, 0, 0],
    [0,  0, 0, 1, 0, 0],
    [0,  0, 0, 0, 0, 1],
    [1,  0, 0, 0, 0, 0]
  ];
  for (const [i, feature] of features.entries()) {
    const path = loop(feature, feature.r + 0.012);
    const run = Disk.compile(features, mixed, path);
    const { lines } = run.frame();
    assert.deepEqual(run.matrix, matrix);
    // A planar meridian around a crosscap represents twice its core.
    const weight = feature.type === "crosscap" ? 2 : 1;
    assert.deepEqual(run.coordinates, features.map((_, j) => j === i ? weight : 0));
    assert.deepEqual(coordinates(features, lines, "curve"), matrix.map(row => row[i] * weight));
    if (feature.type === "puncture") {
      assert.equal(lines.length, 1);
      for (const puncture of [p1, p2, p3]) {
        const expected = matrix[features.indexOf(puncture)][i];
        assert.ok(Math.abs(turns(lines[0], puncture) - expected) < 1e-8);
      }
    }
  }
});
