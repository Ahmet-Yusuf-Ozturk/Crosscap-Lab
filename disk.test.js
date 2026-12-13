const test = require("node:test");
const assert = require("node:assert/strict");
const Disk = require("./disk.js");
const S = require("./engine.js");
const H = require("./homology.js");
const { point, distance, radius, PI } = S;
const move = (op, a = 1, b = 2) => ({ op, pair: ["c" + a, "c" + b] });
const near = (p, q, eps = 1e-8) => assert.ok(distance(p, q) < eps, JSON.stringify({ p, q }));
const build = (rows, initial = []) => rows.reduce((fs, row) => Disk.add(fs, ...row), initial);
const mixed = build([
  ["crosscap", 0, 0.55], ["puncture", 0, 0], ["boundary", 0, -0.38]
], Disk.base());
const narrow = build([
  ["crosscap", -0.69, -0.2, 0.105], ["crosscap", 0.69, 0.2, 0.15],
  ["boundary", -0.23, -0.05, 0.15], ["puncture", 0, 0], ["crosscap", 0.23, 0.06, 0.13]
]);

test("feature IDs, spacing, pair membership and source paths are checked", () => {
  const base = Disk.base();
  const extra = Disk.add(base, "crosscap", 0, 0);
  assert.equal(extra.at(-1).id, "c3");
  assert.equal(base.length, 2);
  assert.throws(() => Disk.add(base, "boundary", 0.92, 0), RangeError);
  assert.throws(() => Disk.add(base, "puncture", S.d, 0), RangeError);
  assert.throws(() => Disk.add(base, "puncture", NaN, 0), RangeError);
  assert.throws(() => Disk.check([...base, { ...base[0], y: 0.5 }]), TypeError);
  for (const id of ["c1", "c8", "p1", "b1"]) {
    assert.throws(() => Disk.chart(mixed, ["c1", id]), RangeError);
  }
  const invalid = { kind: "arc", pieces: [[point(-1, 0), point(1, 0)]] };
  assert.throws(() => Disk.compile(base, [move("U")], invalid), RangeError);
  const empty = Disk.compile([], [], invalid);
  assert.equal(empty.duration, 0);
  assert.deepEqual(empty.frame().lines, invalid.pieces);
});

test("the standard pair reproduces the original trace, including partial phases", () => {
  const path = { kind: "arc", ...S.presets.arc[0] };
  const word = ["Y", "T-", "U-"];
  const run = Disk.compile(Disk.base(), word.map(op => move(op)), path);
  assert.equal(run.duration, 4);
  assert.deepEqual(run.matrix, S.matrix(word));
  const prepared = S.subdivide(path.pieces);
  for (const t of [-1, 0.35, 1.6, 2.5, 4, 5]) {
    const state = S.frame(word, t), frame = run.frame(t);
    assert.deepEqual(frame.state, state);
    assert.deepEqual(frame.lines, S.trace(prepared, state));
  }
});

function predict(matrix, v) {
  return v && matrix.map(row => row.reduce((sum, a, i) => sum + a * v[i], 0));
}

test("pair order, independent of feature storage order, determines the sign of T and Y", () => {
  const path = { kind: "curve", ...S.presets.curve[1] };
  for (const features of [Disk.base(), Disk.base().reverse()]) {
    for (const op of ["T", "T-", "Y", "Y-"]) {
      for (const action of [move(op, 1, 2), move(op, 2, 1)]) {
        const run = Disk.compile(features, [action], path);
        const measured = H.coordinates(features, run.frame().lines, path.kind);
        assert.deepEqual(measured, predict(run.matrix, run.coordinates));
      }
    }
  }
});

test("detour charts are invertible, avoid other features and respect both antipodal rims", () => {
  for (const features of [mixed, narrow]) {
    const patch = Disk.chart(features, ["c1", "c2"]);
    const reverse = Disk.chart(features, ["c2", "c1"]);
    assert.ok(patch.detours >= 1);
    for (let i = -120; i <= 120; i++) {
      const x = i / 120;
      for (let j = -8; j <= 8; j++) {
        const p = point(x, j * Math.sqrt(1 - x * x) / 8);
        const q = patch.toWorld(p);
        near(patch.toLocal(q), p);
        near(reverse.toWorld(point(-p.x, -p.y)), q);
        assert.ok(radius(q) < 1);
        for (const f of features.slice(2)) assert.ok(distance(q, f) > f.r);
      }
    }
    for (let n = 0; n < 96; n++) {
      const a = n * PI / 48;
      const rim = (f, r) => point(f.x + r * Math.cos(a), f.y + r * Math.sin(a));
      assert.ok(radius(patch.toLocal(rim(point(0, 0), 1))) > 1);
      for (const f of features.slice(2)) assert.ok(radius(patch.toLocal(rim(f, f.r))) > 1);
      for (const [i, f] of features.slice(0, 2).entries()) {
        const q = patch.toWorld(S.rim(S.centers[i], a));
        const other = patch.toWorld(S.rim(S.centers[i], a + PI));
        assert.ok(Math.abs(distance(q, f) - f.r) < 1e-8);
        near(other, point(2 * f.x - q.x, 2 * f.y - q.y));
      }
    }
  }
});

test("long paths outside a narrow support stay within the sampling budget", () => {
  const word = [move("U"), move("Y", 3, 1), move("T-", 2, 3)];
  const path = {kind: "curve", ...Disk.presets(narrow).curve.find(p => p.name === "Around b₁")};
  const run = Disk.compile(narrow, word, path);
  const lines = run.frame().lines;
  assert.deepEqual(H.coordinates(narrow, lines, "curve"), run.coordinates);
  // A more accurate trace can be larger than the previous uniform sample.
  // The preparation limit for a following pair is 200,000 subdivisions.
  assert.ok(lines.flat().length < 200000);
});

function checkTrace(features, path, lines) {
  assert.ok(lines.length);
  for (const [i, line] of lines.entries()) {
    for (const [j, p] of line.entries()) {
      assert.ok(radius(p) <= 1 + 1e-7);
      for (const f of features) assert.ok(distance(p, f) >= f.r - 1e-7);
      if (j) assert.ok(distance(p, line[j - 1]) < 0.02);
    }
    if (i === lines.length - 1 && path.kind === "arc") {
      near(lines[0][0], path.pieces[0][0]);
      near(line.at(-1), path.pieces.at(-1).at(-1));
    } else {
      const p = line.at(-1), q = lines[(i + 1) % lines.length][0];
      if (distance(p, q) < 1e-6) continue;
      assert.ok(features.some(f => f.type === "crosscap" && Math.abs(distance(p, f) - f.r) < 1e-6 &&
        distance(q, point(2 * f.x - p.x, 2 * f.y - p.y)) < 1e-6));
    }
  }
}

test("mixed moves preserve endpoints and seam pairs and realize the predicted integral action", () => {
  const paths = [
    { kind: "arc", ...S.presets.arc[1] },
    { kind: "curve", ...S.presets.curve[1] },
    { kind: "arc", pieces: [[point(0, 0), point(0, -0.29)]] }
  ];
  const words = [
    [move("U", 1, 2), move("Y", 3, 1), move("T-", 2, 3)],
    [move("T", 2, 1), move("Y-", 3, 2), move("U-", 1, 3)]
  ];
  for (const word of words) {
    for (const path of paths) {
      const run = Disk.compile(mixed, word, path);
      // Seek backward over runs to exercise lazy preparation and caching.
      for (const [t, count] of [[4, 3], [3, 2], [1, 1], [0, 0]]) {
        const { lines } = run.frame(t);
        checkTrace(mixed, path, lines);
        const M = H.matrix(mixed, word.slice(0, count));
        assert.deepEqual(H.coordinates(mixed, lines, path.kind), predict(M, run.coordinates));
      }
    }
  }
});
