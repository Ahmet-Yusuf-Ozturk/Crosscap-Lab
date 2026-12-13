const test = require("node:test");
const assert = require("node:assert/strict");
const Disk = require("./disk.js");
const {build} = require("./geometry3d.js");

function pair(x1, y1, x2, y2, r = 0.09, n = 1) {
  return [{id: "h" + n, mate: "h" + (n + 1), type: "handle", x: x1, y: y1, r},
    {id: "h" + (n + 1), mate: "h" + n, type: "handle", x: x2, y: y2, r}];
}
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) < tolerance, a + " vs " + b);
const unit = p => near(Math.hypot(p.x, p.y, p.z), 1);
const finite = p => [p.x, p.y, p.z].every(Number.isFinite);
const standard = Disk.addHandle([], 0, 0);

// Every interior edge belongs to exactly two triangles, traversed in
// opposite directions. Count exposed edges independently of the renderer.
function checkMesh(mesh, chi) {
  const {positions: p, normals: n, indices: idx} = mesh;
  assert.equal(p.length, n.length);
  assert.ok(p.every(Number.isFinite));
  const N = p.length / 3, edges = new Map();
  for (let i = 0; i < p.length; i += 3) near(Math.hypot(n[i], n[i + 1], n[i + 2]), 1);
  for (let i = 0; i < idx.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = idx[i + j], b = idx[i + (j + 1) % 3];
      assert.ok(Number.isInteger(a) && a >= 0 && a < N);
      const key = Math.min(a, b) * N + Math.max(a, b), sign = a < b ? 1 : -1;
      if (edges.has(key)) {
        assert.equal(edges.get(key), -sign);
        edges.set(key, 0);
      } else edges.set(key, sign);
    }
    const a = 3 * idx[i], b = 3 * idx[i + 1], c = 3 * idx[i + 2];
    const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
    const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
    for (const j of [a, b, c]) {
      assert.ok((y * w - z * v) * n[j] + (z * u - x * w) * n[j + 1] + (x * v - y * u) * n[j + 2] > 0);
    }
  }
  assert.equal(N - edges.size + idx.length / 3, chi);
  assert.equal([...edges.values()].filter(Boolean).length, mesh.boundaries.reduce((s, l) => s + l.length - 1, 0));
  for (const line of mesh.boundaries) near(dist(line[0], line.at(-1)), 0);
}

test("the disk and true holes have the right exposed edges and winding", () => {
  const disk = build([]);
  checkMesh(disk, 1);
  assert.deepEqual(disk.normal({x: 0.5, y: 0.5}), {x: 0, y: 0, z: 1});
  assert.deepEqual(disk.path([]), []);
  const features = Disk.add(Disk.add(Disk.add([], "boundary", -0.4, 0.1, 0.23),
    "boundary", 0.4, 0.3, 0.145), "puncture", 0, -0.37);
  const mesh = build(features);
  checkMesh(mesh, -1); // The puncture is a marked point, never a circular hole.
  assert.equal(mesh.boundaries.length, 3);
  for (let i = 1; i < 3; i++) {
    const f = features[i - 1];
    for (const p of mesh.boundaries[i]) near(Math.hypot(p.x - f.x, p.y - f.y), f.r);
  }
  for (const line of mesh.grid) {
    assert.ok(line.length >= 2 && line.every(finite));
    for (const f of features.slice(0, 2)) {
      const a = line[0], b = line.at(-1);
      const dx = a.x - b.x, dy = a.y - b.y;
      const t = Math.max(0, Math.min(1, ((f.x - b.x) * dx + (f.y - b.y) * dy) / (dx * dx + dy * dy)));
      assert.ok(Math.hypot(b.x + t * dx - f.x, b.y + t * dy - f.y) >= f.r - 1e-9);
    }
  }
});

test("an arched handle welds both mouths to the disk and leaves just the outer boundary", () => {
  const mesh = build(standard);
  checkMesh(mesh, -1);
  assert.equal(mesh.boundaries.length, 1);
  assert.equal(mesh.handles[0].id, "h1");
  assert.equal(mesh.handles[0].mate, "h2");
  assert.ok(mesh.indices.length / 3 < 30000);
  assert.ok(mesh.grid.some(line => line.every(finite) && line.some(p => p.z > 0.2)));
  const {center, radius} = mesh.handles[0];
  assert.ok(center.z > 2 * radius);
  near(mesh.lift({x: -0.18, y: 0.09}).z, center.z + radius);
  assert.deepEqual(mesh.warnings, []);
});

test("the full reflected rim, its normal, and nearby lifts agree through tilted handles", () => {
  for (const features of [standard, pair(0.13, 0.47, 0.13, -0.32), pair(0.32, -0.19, -0.29, 0.44, 0.12)]) {
    const [a, b] = features, mesh = build(features);
    for (let i = 0; i < 80; i++) {
      const t = i * Math.PI / 40;
      const p = (f, sign, d = 0) => ({x: f.x + (f.r + d) * Math.cos(t), y: f.y + sign * (f.r + d) * Math.sin(t)});
      const first = p(a, 1), second = p(b, -1);
      const m = mesh.lift(first);
      near(dist(m, mesh.lift(second)), 0);
      near(dist(m, mesh.handles[0].center), mesh.handles[0].radius);
      near(dist(mesh.normal(first), mesh.normal(second)), 0);
      unit(mesh.normal(first));
      const left = mesh.lift(p(a, 1, 1e-6)), right = mesh.lift(p(b, -1, 1e-6));
      // The two halves approach the common ring with opposite derivatives.
      near(dist(left, right), dist(left, m) + dist(m, right), 1e-9);
    }
  }
});

test("vertical facing rims join without an artificial full turn around the tube", () => {
  const mesh = build(pair(0.1, -0.3, 0.1, 0.3));
  const points = mesh.path([{x: 0.1, y: -0.21}, {x: 0.1, y: 0.21}]);
  assert.ok(points.length > 20);
  for (const p of points) near(p.x, 0.1);
  near(dist(points[0], points.at(-1)), 0);
});

test("a long source segment with both ends and midpoint flat still follows both collars", () => {
  const mesh = build(standard);
  const line = [{x: -0.9, y: 0.106}, {x: 0.9, y: 0.106}];
  const path = mesh.path(line);
  assert.ok(path.length > 50 && path.every(finite));
  assert.ok(path.some(p => p.z > 0.1 && p.x < 0));
  assert.ok(path.some(p => p.z > 0.1 && p.x > 0));
  near(path[0].z, 0);
  near(path.at(-1).z, 0);
  for (let i = 1; i < path.length; i++) assert.ok(dist(path[i - 1], path[i]) <= 0.025001);
  const p = {x: -0.18, y: 0.11};
  near(dist(mesh.lift(p), mesh.path([p], 0.006)[0]), 0.006);
});

test("the lifts of completed handle twists rejoin precisely at the seam", () => {
  const mesh = build(standard);
  const path = {...Disk.presets(standard).arc[0], kind: "arc"};
  for (const op of ["A", "B", "A-", "B-"]) {
    const run = Disk.compile(standard, [{op, pair: ["h1", "h2"]}], path);
    const lines = run.frame().lines.map(line => mesh.path(line));
    for (let i = 1; i < lines.length; i++) near(dist(lines[i - 1].at(-1), lines[i][0]), 0, 1e-6);
  }
});

test("intersecting projections can be separated vertically and unresolved contacts are flagged", () => {
  const cross = [...pair(-0.42, 0, 0.42, 0), ...pair(0, -0.42, 0, 0.42, 0.09, 3)];
  const mesh = build(Disk.add(cross, "boundary", -0.67, 0.45));
  checkMesh(mesh, -4);
  assert.deepEqual(mesh.warnings, []);
  const [a, b] = mesh.handles;
  assert.ok(dist(a.center, b.center) > a.radius + b.radius);
  const overlap = [...pair(-0.32, 0, 0.32, 0), ...pair(0, 0, 0, 0.66, 0.09, 3)];
  const immersed = build(overlap);
  assert.ok(immersed.warnings.length);
  checkMesh(immersed, -3);
});

test("crosscaps and unmatched rims are rejected without changing the source layout", () => {
  assert.throws(() => build(Disk.base()), /orientable/);
  assert.throws(() => build(standard.slice(1)), /paired/);
  assert.throws(() => build([standard[0], {...standard[1], r: 0.11}]), /paired/);
  const frozen = Object.freeze(standard.map(p => Object.freeze({...p})));
  const mesh = build(frozen);
  assert.ok(mesh.positions.length > 0);
});
