const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("./disk.js");
const G = require("./geometry3d.js");
const radius = p => Math.hypot(p.x, p.y, p.z);
const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) < tolerance, a + " vs " + b);
const torus = D.addHandle([], 0, 0, .14, .78);
const double = D.addHandle(D.addHandle([], 0, .34, .12, .8), 0, -.34, .12, .8);
const withFeatures = layout => D.add(D.add(layout, "boundary", -.18, -.56, .07), "puncture", .09, .22);
const close = f => G.build(f, {closed: true});

// Check actual adjacencies, not just the renderer’s list of exposed rims.
// Every vertex must be reached, with each undirected edge used once each way.
function verify(mesh, genus) {
  const {indices: idx, positions: p, normals: n} = mesh;
  const count = p.length / 3;
  assert.equal(mesh.closed, true);
  assert.deepEqual(mesh.boundaries, []);
  assert.equal(p.length, n.length);
  const edges = new Map(), adjacent = Array.from({length: count}, () => []);
  for (let i = 0; i < p.length; i += 3) near(Math.hypot(n[i], n[i + 1], n[i + 2]), 1);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = idx.slice(i, i + 3).map(x => x * 3);
    const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
    const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
    for (const k of [a, b, c]) {
      assert.ok((y * w - z * v) * n[k] + (z * u - x * w) * n[k + 1] + (x * v - y * u) * n[k + 2] > 0);
    }
    for (let j = 0; j < 3; j++) {
      const from = idx[i + j], to = idx[i + (j + 1) % 3];
      adjacent[from].push(to);
      const key = Math.min(from, to) * count + Math.max(from, to), sign = from < to ? 1 : -1;
      if (!edges.has(key)) edges.set(key, sign);
      else {
        assert.equal(edges.get(key), -sign);
        edges.set(key, 0);
      }
    }
  }
  for (const balance of edges.values()) assert.equal(balance, 0);
  const reached = new Set([0]);
  for (const i of reached) for (const j of adjacent[i]) reached.add(j);
  assert.equal(reached.size, count);
  assert.equal(count - edges.size + idx.length / 3, 2 - 2 * genus);
}

test("capping every rim gives a connected closed orientable mesh of the chosen genus", () => {
  for (const [genus, layout] of [[], torus, double].entries()) {
    const features = withFeatures(layout);
    const open = G.build(features);
    const closed = close(features);
    assert.equal(open.closed, false);
    assert.equal(open.boundaries.length, 2);
    verify(closed, genus);
    assert.equal(closed.handles.length, genus);
    assert.deepEqual(closed.warnings, []);
    assert.deepEqual(open.boundaries, G.build(features, {closed: false}).boundaries);
  }
});

test("the sphere maps the source rim to its equator and refines chords along great circles", () => {
  const sphere = close(withFeatures([]));
  const p = {x: -.6, y: -.8}, q = {x: .6, y: .8};
  const path = sphere.path([p, q]);
  assert.ok(path.length > 100);
  near(distance(path[0], {...p, z: 0}), 0);
  near(distance(path.at(-1), {...q, z: 0}), 0);
  near(distance(sphere.lift({x: 0, y: 0}), {x: 0, y: 0, z: 1}), 0);
  for (const point of path) near(radius(point), 1);
  for (const point of sphere.path([p, q], .01)) near(radius(point), 1.01);
  for (const line of sphere.grid) for (const point of line) near(radius(point), 1);
  const hole = {x: -.18, y: -.56};
  near(distance(sphere.lift(hole), sphere.normal(hole)), 0);
  near(radius(sphere.lift(hole)), 1);
});

test("closing a handled surface keeps the disk lift, seam and original arc endpoints", () => {
  const features = withFeatures(torus);
  const open = G.build(features), closed = close(features);
  const [a, b, hole] = features;
  const p = {x: hole.x, y: hole.y + hole.r};
  const first = {x: a.x, y: a.y - a.r}, second = {x: b.x, y: b.y + b.r};
  const q = {x: b.x, y: Math.sqrt(1 - b.x ** 2)};
  const pieces = [[p, first], [second, q]];
  assert.equal(D.validate("arc", pieces, features), "");
  const paths = pieces.map(line => closed.path(line));
  assert.deepEqual(paths, pieces.map(line => open.path(line)));
  near(distance(paths[0].at(-1), paths[1][0]), 0);
  near(distance(paths[0][0], {...p, z: 0}), 0);
  near(distance(paths[1].at(-1), {...q, z: 0}), 0);
  near(distance(closed.lift(hole), {...hole, z: 0}), 0);
  assert.throws(() => close(D.base()), /orientable/);
});
