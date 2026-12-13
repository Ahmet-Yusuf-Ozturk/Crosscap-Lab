const test = require("node:test");
const assert = require("node:assert/strict");
const { point, distance, radius } = require("./engine.js");
const Pen = require("./draw.js");
const Paths = require("./paths.js");
const Disk = require("./disk.js");

function pair(x1, y1, x2, y2, r = 0.09, index = 1) {
  const a = "h" + index, b = "h" + (index + 1);
  return [
    { id: a, mate: b, type: "handle", x: x1, y: y1, r },
    { id: b, mate: a, type: "handle", x: x2, y: y2, r }
  ];
}

const standard = pair(-0.18, 0, 0.18, 0);
const near = (p, q) => assert.ok(distance(p, q) < 1e-9, JSON.stringify({ p, q }));
function outer(f, x, y) {
  const dot = f.x * x + f.y * y;
  const t = Math.sqrt(1 - radius(f) ** 2 + dot * dot) - dot;
  return point(f.x + x * t, f.y + y * t);
}
function draw(features, kind, ...clicks) {
  let state = { pieces: [], done: false };
  for (const p of clicks) {
    assert.equal(state.done, false);
    state = Pen.next(kind, state.pieces, p, features);
    assert.ifError(state.error);
  }
  if (state.done) assert.equal(Pen.validate(kind, state.pieces, features), "");
  return state;
}

test("oblique passages preserve horizontal offsets and reflect vertical offsets in either direction", () => {
  const features = pair(-0.35, 0.18, 0.37, -0.04, 0.125);
  const [a, b] = features;
  const p = outer(a, 0.6, 0.8), q = outer(b, 0.6, -0.8);
  const entry = point(a.x + 0.075, a.y + 0.1), exit = point(b.x + 0.075, b.y - 0.1);
  for (const [from, through, to, first, second] of [[p, a, q, entry, exit], [q, b, p, exit, entry]]) {
    const { pieces, done } = draw(features, "arc", from, through, to);
    assert.ok(done);
    assert.equal(pieces.length, 2);
    near(pieces[0].at(-1), first);
    near(pieces[1][0], second);
  }
});

test("a handle rim continues an arc instead of anchoring it", () => {
  const [a, b] = standard;
  const p = outer(a, 0, 1), entry = point(a.x, a.r);
  const { pieces, done } = draw(standard, "arc", p, entry);
  assert.equal(done, false);
  near(pieces[1][0], point(b.x, -b.r));
  assert.ok(Pen.validate("arc", [[p, entry]], standard));
  const inward = Pen.next("arc", pieces, b, standard);
  assert.ok(inward.error);
  assert.equal(inward.pieces, pieces);
  assert.ok(Pen.next("curve", [], a, standard).error);
});

test("a curve can close on the other rim or continue through the seam and close later", () => {
  const [a, b] = standard;
  const top = point(a.x, a.r), bottom = point(b.x, -b.r);
  const waypoints = [point(a.x, 0.24), point(0, 0.24), point(0, -0.24), point(b.x, -0.24)];
  const single = draw(standard, "curve", top, ...waypoints, point(b.x + 0.012, -b.r - 0.01));
  assert.ok(single.done);
  near(single.pieces[0].at(-1), bottom);
  const split = draw(standard, "curve", ...waypoints, bottom, waypoints[0]);
  assert.ok(split.done);
  assert.equal(split.pieces.length, 2);
  near(split.pieces[1][0], top);
  assert.ok(Pen.validate("curve", [[top, ...waypoints, point(b.x, b.r)]], standard));
});

test("a tangent does not jump and a chord through a handle interior is invalid", () => {
  const tangent = draw(standard, "curve", point(-0.6, 0.09), point(0.6, 0.09));
  assert.equal(tangent.pieces.length, 1);
  assert.match(Pen.validate("arc", [[point(-1, 0), point(1, 0)]], standard), /handle/i);
});

test("only reciprocal mate rims with matching points can be joined", () => {
  const [a, b] = standard;
  const others = pair(-0.46, 0.35, 0.46, 0.35, 0.09, 3);
  const first = [outer(a, 0, 1), point(a.x, a.r)];
  for (const f of [a, ...others]) {
    const second = [point(f.x, -f.r), outer(f, 0, -1)];
    assert.match(Pen.validate("arc", [first, second], [...standard, ...others]), /handle/i);
  }
  for (const fs of [[a], [a, { ...b, mate: "h3" }], [a, { ...b, r: 0.12 }]]) {
    assert.ok(Pen.next("arc", [[first[0]]], a, fs).error);
  }
});

test("a handle supplies a passage, meridian and longitude on horizontal and tilted disks", () => {
  for (const features of [standard, pair(-0.26, -0.1, 0.24, 0.08),
    pair(-0.25, 0.08, 0.25, -0.08), pair(0, 0.24, 0, -0.24)]) {
    const { arc, curve } = Paths.presets(features);
    assert.equal(arc[0].name, "Through handle h₁");
    assert.equal(arc[0].pieces.length, 2);
    const meridian = curve.find(c => c.name.startsWith("Meridian")).pieces[0];
    const longitude = curve.find(c => c.name.startsWith("Longitude")).pieces[0];
    assert.deepEqual(Disk.coordinates(features, [longitude], "curve"), [0, 1]);
    near(meridian[0], meridian.at(-1));
    assert.ok(meridian[1].y > meridian[0].y);
    assert.ok(distance(longitude[0], longitude.at(-1)) > 0.1);
    for (const [kind, choices] of Object.entries({ arc, curve })) {
      for (const choice of choices) assert.equal(Pen.validate(kind, choice.pieces, features), "", choice.name);
    }
  }
});

test("two handles and a puncture keep distinct presets and avoid each other's rims", () => {
  const features = [...pair(-0.52, 0, -0.2, 0), ...pair(0.2, 0, 0.52, 0, 0.09, 3),
    { id: "p1", type: "puncture", x: -0.36, y: 0, r: 0 }];
  const { arc, curve } = Paths.presets(features);
  assert.equal(arc.filter(p => p.name.includes("handle")).length, 2);
  for (const name of ["h₁", "h₂"]) {
    assert.ok(arc.some(p => p.name === "Through handle " + name));
    assert.ok(curve.some(p => p.name === "Longitude of " + name));
    assert.ok(curve.some(p => p.name === "Meridian of " + name));
  }
  for (const [kind, choices] of Object.entries({ arc, curve })) {
    assert.equal(new Set(choices.map(p => p.name)).size, choices.length);
    for (const p of choices) assert.equal(Pen.validate(kind, p.pieces, features), "");
  }
  const longitude = curve.find(c => c.name === "Longitude of h₁");
  assert.deepEqual(Disk.coordinates(features, longitude.pieces, "curve"), [0, 1, 0, 0, 0]);
});

test("the default meridian and longitude represent the basis used in both twists", () => {
  const features = Disk.addHandle([], 0, 0);
  const { curve } = Disk.presets(features);
  for (const [op, name, input, output] of [
    ["A", "Longitude of h₁", [0, 1], [-1, 1]],
    ["B", "Meridian of h₁", [1, 0], [1, 1]]
  ]) {
    const path = { ...curve.find(c => c.name === name), kind: "curve" };
    const plan = Disk.compile(features, [{ op, pair: ["h1", "h2"] }], path);
    assert.deepEqual(plan.coordinates, input);
    assert.deepEqual(Disk.coordinates(features, plan.frame().lines, "curve"), output);
  }
});

test("display numbers follow the order of handle pairs even after deletion and reuse of IDs", () => {
  const later = pair(0.25, -0.26, 0.25, 0.26, 0.09, 3);
  const earlier = pair(-0.4, -0.25, -0.4, 0.25);
  const puncture = { id: "p1", type: "puncture", x: 0.25, y: 0, r: 0 };
  for (const features of [[...later, puncture], [later[0], ...earlier, later[1], puncture]]) {
    const { arc, curve } = Paths.presets(features);
    assert.equal(arc[0].name, "Through handle h₁");
    const first = curve.find(c => c.name === "Longitude of h₁");
    assert.ok(first);
    near(first.pieces[0][0], point(0.25, -0.17));
    assert.equal(Pen.validate("curve", first.pieces, features), "");
  }
});
