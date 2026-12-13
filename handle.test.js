const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("./disk.js");
const H = require("./homology.js");
const S = require("./engine.js");
const { point, rotate, distance, radius, PI } = S;
const fs = D.addHandle([], 0, 0);
const pair = ["h1", "h2"];
const move = (op, ids = pair) => ({ op, pair: ids });
const word = (...ops) => ops.map(op => move(op));
const guide = (features, op) => ({ kind: "curve", pieces: D.chart(features, pair, op).guide });
const near = (a, b, eps = 1e-8) => assert.ok(distance(a, b) < eps, JSON.stringify({ a, b }));
const reflected = (a, f, g) => point(g.x + a.x - f.x, g.y - (a.y - f.y));

function checkClosed(lines, features) {
  assert.ok(lines.length);
  for (const [i, line] of lines.entries()) {
    for (const [j, p] of line.entries()) {
      assert.ok(radius(p) <= 1 + 1e-8);
      for (const f of features) assert.ok(distance(p, f) >= f.r - 1e-7);
      if (j) assert.ok(distance(p, line[j - 1]) < 0.02);
    }
    const a = line.at(-1), b = lines[(i + 1) % lines.length][0];
    if (distance(a, b) < 1e-6) continue;
    const f = features.find(h => h.type === "handle" && Math.abs(distance(a, h) - h.r) < 1e-6);
    assert.ok(f, "Unexpected break away from a rim");
    near(b, reflected(a, f, features.find(g => g.id === f.mate)), 1e-6);
  }
}

test("adding a handle creates one reciprocal pair and preserves the original layout", () => {
  assert.deepEqual(D.add([], "handle", 0, 0), fs);
  const all = D.addHandle(fs, 0, 0.52, 0.075, 0.5);
  assert.equal(fs.length, 2);
  assert.deepEqual(all.map(f => f.mate), ["h2", "h1", "h4", "h3"]);
  assert.equal(all[2].x, -0.25);
  for (const bad of [[fs[0]], [fs[0], { ...fs[1], r: 0.06 }],
    [fs[0], { ...fs[1], mate: "h2" }], [{ ...fs[0], mate: "h1" }, fs[1]]]) {
    assert.throws(() => D.check(bad));
  }
  for (const op of ["A", "B-", "D", "U", "H"]) {
    const moves = [move(op, ["h1", "h3"])];
    assert.throws(() => D.compile(all, moves, guide(fs, "A")), RangeError);
    assert.throws(() => H.matrix(all, moves), RangeError);
  }
});

test("project metadata distinguishes the editor models without restricting direct SDK layouts", () => {
  const read = obj => D.readProject(JSON.stringify(obj));
  const torus = { version: 1, features: fs, moves: word("A", "B"), time: 1.35, path: guide(fs, "A") };
  for (const project of [torus, { ...torus, planar: true }, D.example(), { ...D.example(), planar: false }]) {
    assert.deepEqual(read(project), project);
  }
  for (const planar of [1, "true", null, false]) assert.throws(() => read({ ...torus, planar }), RangeError);
  assert.throws(() => read({ ...D.example(), planar: true }), RangeError);
  const mixed = { ...torus, features: D.add(fs, "crosscap", 0, 0.65) };
  assert.doesNotThrow(() => D.compile(mixed.features, mixed.moves, mixed.path).frame());
  assert.throws(() => read(mixed), RangeError);
});

test("the B strip identifies facing ends by the world reflection, even after tilting and detouring", () => {
  for (const angle of [0, 0.42, PI / 2, -1.25, PI, -2.76]) {
    const handles = D.addHandle([], 0, 0, 0.08, 0.94).map(h => ({ ...h, ...rotate(h, angle) }));
    const items = D.add(handles, "boundary", 0, 0, 0.11);
    const chart = D.chart(items, pair, "B");
    assert.equal(chart.detours, 1);
    for (let i = -20; i <= 20; i++) {
      const y = i / 200, x = S.d - Math.sqrt(S.r ** 2 - y * y);
      const a = chart.toWorld(point(-x, y)), b = chart.toWorld(point(x, y));
      near(b, reflected(a, handles[0], handles[1]));
      for (const u of [-x, -x / 3, 0, x / 3, x]) {
        const p = point(u, y), world = chart.toWorld(p);
        near(chart.toLocal(world), p);
        assert.ok(distance(world, items[2]) > items[2].r);
      }
    }
    assert.deepEqual(D.coordinates(items, chart.guide, "curve"), [0, 1, 0]);
    assert.equal(D.validate("curve", chart.guide, items), "");
    const image = D.compile(items, word("B-"), guide(items, "A")).frame().lines;
    checkClosed(image, items);
    assert.deepEqual(D.coordinates(items, image, "curve"), [1, -1, 0]);
  }
});

test("positive and negative twists act on the oriented basis and preserve quotient continuity", () => {
  for (const [op, source, expected] of [
    ["A", "B", [-1, 1]], ["A-", "B", [1, 1]], ["B", "A", [1, 1]], ["B-", "A", [1, -1]]
  ]) {
    for (const ids of [pair, pair.slice().reverse()]) {
      const path = guide(fs, source);
      const run = D.compile(fs, [move(op, ids)], path);
      assert.equal(run.duration, 1);
      assert.equal(run.steps[0].type, op[0]);
      assert.equal(run.frame(0.5).state.cut, true);
      const result = run.frame();
      assert.equal(result.state.angle, 0);
      assert.equal(result.state.cut, false);
      checkClosed(result.lines, fs);
      assert.deepEqual(D.coordinates(fs, result.lines, "curve"), expected);
    }
  }
});

test("a path coincident with the B cut follows a single lip, including during adaptive refinement", () => {
  const run = D.compile(fs, word("B"), guide(fs, "B"));
  for (const t of [0, 0.12, 0.5, 0.91, 1]) {
    const { lines, patch } = run.frame(t);
    checkClosed(lines, fs);
    for (const line of lines) {
      for (const p of line) assert.ok(Math.abs(patch.toLocal(p).y) < 1e-7);
    }
  }
});

test("inverse pairs undo exactly, and both sides of the braid relation agree on integral H₁", () => {
  const path = { kind: "arc", ...D.presets(fs).arc[0] };
  for (const op of ["A", "B"]) {
    const run = D.compile(fs, word(op, op + "-"), path);
    assert.deepEqual(run.frame().lines, run.frame(0).lines);
  }
  for (const w of [word("A", "B", "A"), word("B", "A", "B")]) {
    const run = D.compile(fs, w, path);
    assert.deepEqual(run.matrix, [[0, -1], [1, 0]]);
    const { lines } = run.frame();
    near(lines[0][0], path.pieces[0][0]);
    near(lines.at(-1).at(-1), path.pieces.at(-1).at(-1));
    assert.deepEqual(D.coordinates(fs, lines, "arc"), [-run.coordinates[1], run.coordinates[0]]);
  }
});

test("a reference longitude crossing a different support contributes the signed intersection", () => {
  const horizontal = D.addHandle([], 0, 0, 0.08, 0.94);
  for (const [type, op, expected] of [
    ["puncture", "H", [0, 1, 1, -1]], ["crosscap", "T", [0, 1, 2, 2]],
    ["handle", "B", [0, 1, 0, -1]]
  ]) {
    const all = type === "handle" ? D.addHandle(horizontal, 0, 0.46, 0.08, 0.8)
      .map((f, i) => i < 2 ? f : { ...f, x: 0, y: f.x }) :
      D.add(D.add(horizontal, type, 0, -0.42), type, 0, 0.42);
    const moves = [move(op, all.slice(2).map(f => f.id))];
    const run = D.compile(all, moves, guide(all, "B"));
    assert.deepEqual(run.coordinates, [0, 1, 0, 0]);
    assert.deepEqual(run.matrix.map(row => row[1]), expected);
    assert.deepEqual(D.coordinates(all, run.frame().lines, "curve"), expected);
  }
});
