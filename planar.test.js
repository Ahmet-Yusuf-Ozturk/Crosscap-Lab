const test = require("node:test");
const assert = require("node:assert/strict");
const Disk = require("./disk.js");
const H = require("./homology.js");
const { sample } = require("./physics.js");
const { rigid, d, r, TAU, radius, point, rotate, distance, series } = require("./engine.js");

const layout = (...rows) => rows.reduce((fs, row) => Disk.add(fs, ...row), []);
const arc = (...line) => ({ kind: "arc", pieces: [line] });
const move = (op, ...pair) => ({ op, pair });
const near = (a, b, eps = 1e-8) => assert.ok(distance(a, b) < eps, JSON.stringify({ a, b }));
const bb = layout(["boundary", -0.38, 0, 0.13], ["boundary", 0.44, 0, 0.08]);
const bp = layout(["boundary", -0.38, 0, 0.13], ["puncture", 0.44, 0]);
const pp = layout(["puncture", -0.38, 0], ["puncture", 0.44, 0]);
const start = point(-1, 0);
const pathToFirst = fs => arc(start, point(fs[0].x - fs[0].r, 0));
const around = (op, fs) => move(op, fs[0].id, fs[1].id);

test("D accepts a planar pair, rejects crosscaps, and survives project loading", () => {
  const items = [...bp, ...layout(["crosscap", 0, 0.6])];
  const path = pathToFirst(items);
  for (const pair of [["b1", "b1"], ["p1", "p2"], ["c1", "p1"], ["b1", "c1"], ["b1"]]) {
    const moves = [{ op: "D", pair }];
    assert.throws(() => Disk.compile(items, moves, path), RangeError);
    assert.throws(() => H.matrix(items, moves), RangeError);
  }
  const project = { version: 1, features: items, path, moves: [move("D-", "p1", "b1")], time: 0.4 };
  assert.deepEqual(Disk.readProject(JSON.stringify(project)), project);
});

test("a one-step twist cuts the outer collar, keeping its inner disk stationary", () => {
  for (const fs of [bb, bp, pp]) {
    for (const [op, sign] of [["D", 1], ["D-", -1]]) {
      const path = pathToFirst(fs);
      const run = Disk.compile(fs, [around(op, fs)], path);
      assert.equal(run.duration, 1);
      assert.equal(run.steps[0].type, "D");
      assert.equal(run.steps[0].sign, sign);
      assert.deepEqual(run.matrix, [[1, 0], [0, 1]]);
      for (const t of [0, 0.0001, 0.25, 0.5, 0.9999, 1]) {
        const { lines, state, patch, labels } = run.frame(t);
        const cut = t > 0 && t < 1;
        assert.equal(state.cut, cut);
        assert.equal(state.angle, 0);
        assert.equal(patch.cutRadius, rigid);
        assert.equal(lines.length, cut ? 2 : 1);
        for (const f of fs) assert.equal(labels[f.id], f.id);
        near(lines[0][0], start);
        near(lines.at(-1).at(-1), path.pieces[0][1]);
        if (cut) {
          const moving = patch.toLocal(lines[0].at(-1));
          const fixed = patch.toLocal(lines[1][0]);
          near(fixed, point(-rigid, 0));
          near(moving, rotate(fixed, sign * TAU * sample(t, 0)));
          assert.ok(lines[1].every(p => Math.abs(p.y) < 1e-9));
        }
      }
      // Close by the reverse of the original radial segment. The relative
      // winding around the other feature detects the sign even for punctures.
      const line = run.frame().lines[0];
      const closed = [[...line, start]];
      assert.equal(H.coordinates(fs, closed, "curve")[1], sign);
    }
  }
});

test("both unequal boundary circles are fixed pointwise throughout playback", () => {
  const patch = Disk.chart(bb, ["b1", "b2"]);
  for (const [i, f] of bb.entries()) {
    for (let j = 0; j < 16; j++) {
      const angle = j * TAU / 16;
      const at = (a, extra) => point(f.x + (f.r + extra) * Math.cos(angle + a),
        f.y + (f.r + extra) * Math.sin(angle + a));
      const center = i ? d : -d;
      near(patch.toWorld(point(center + r * Math.cos(angle), r * Math.sin(angle))), at(0, 0));
      const path = arc(at(0, 0), at(0.06, 0.004), at(0.12, 0));
      const run = Disk.compile(bb, [around("D", bb)], path);
      for (const t of [0.25, 0.5, 1]) {
        const { lines } = run.frame(t);
        near(lines[0][0], at(0, 0));
        near(lines.at(-1).at(-1), at(0.12, 0));
      }
    }
  }
});

test("two half twists equal D on punctures, and mixed inverse words cancel without drift", () => {
  const plan = (...ops) => Disk.compile(pp, ops.map(op => around(op, pp)), pathToFirst(pp));
  for (const [full, half] of [["D", "H"], ["D-", "H-"]]) {
    const a = plan(full).frame().lines[0];
    const b = plan(half, half).frame().lines[0];
    assert.equal(a.length, b.length);
    for (let i = 0; i < a.length; i++) near(a[i], b[i]);
  }
  for (const ops of [["D", "D-"], ["H", "H", "D-"], ["H-", "D", "H-"]]) {
    const run = plan(...ops);
    assert.deepEqual(run.frame().lines, run.frame(0).lines);
  }
  const mixed = plan("H", "D", "H-");
  for (const t of [1, 1.25, 1.5, 1.9, 2]) near(mixed.frame(t).lines.at(-1).at(-1), pp[1]);
  near(mixed.frame().lines.at(-1).at(-1), pp[0]);
});

test("the support detours around unselected marks and the sign ignores pair order", () => {
  const fs = layout(["boundary", -0.65, -0.1, 0.101], ["boundary", 0.64, 0.11, 0.086],
    ["crosscap", 0, 0.01, 0.12], ["puncture", 0.2, 0.012]);
  const p = point(-Math.sqrt(0.99), -0.1), q = point(-0.751, -0.1);
  for (const pair of [["b1", "b2"], ["b2", "b1"]]) {
    const run = Disk.compile(fs, [{ op: "D", pair }], arc(p, q));
    const { patch, lines } = run.frame();
    assert.ok(patch.detours > 0);
    assert.equal(lines.length, 1);
    near(lines[0][0], p);
    near(lines[0].at(-1), q);
    for (const x of lines[0]) {
      assert.ok(radius(x) <= 1 + 1e-9);
      for (const f of fs) assert.ok(distance(x, f) >= f.r - 1e-9);
    }
    assert.deepEqual(H.coordinates(fs, [[...lines[0], p]], "curve"), [1, 1, 0, 0]);
  }
});

test("the completed twist feeds the next chart, with the original H₁ class intact", () => {
  const fs = layout(["boundary", -0.45, 0, 0.08], ["puncture", 0.39, 0], ["puncture", 0, 0.55]);
  const moves = [move("D", "b1", "p1"), move("H", "p1", "p2")];
  const path = { kind: "curve", pieces: [series(64, t =>
    point(0.39 + 0.03 * Math.cos(TAU * t), 0.03 * Math.sin(TAU * t)))] };
  const run = Disk.compile(fs, moves, path);
  assert.deepEqual(run.coordinates, [0, 1, 0]);
  assert.deepEqual(H.coordinates(fs, run.frame().lines, "curve"), [0, 0, 1]);
  assert.deepEqual(H.coordinates(fs, run.frame(1).lines, "curve"), [0, 1, 0]);
  assert.deepEqual(run.matrix, [[1, 0, 0], [0, 0, 1], [0, 1, 0]]);
});
