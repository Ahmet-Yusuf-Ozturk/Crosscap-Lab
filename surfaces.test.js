const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("./disk.js");
const {switchTo, eligible, compatible, pairFor} = require("./surfaces.js");

test("mode switches preserve genus, selected handle, time and seam paths", () => {
  const handles = D.addHandle(D.addHandle([], 0, .34), 0, -.34);
  const features = D.add(handles, "puncture", .72, 0);
  const moves = [{op:"B-",pair:["h4","h3"]}];
  const active = {features, moves, time:.7, paths:D.presets(features), kind:"arc"};
  const other = switchTo(false, active);
  assert.deepEqual(other.features.map(f=>f.type), ["crosscap","crosscap","puncture"]);
  assert.deepEqual(switchTo(true,other,active), active);
  assert.deepEqual(pairFor(features,"A","h3"), ["h3","h4"]);
  assert.deepEqual(pairFor(features,"B-","h2"), ["h2","h1"]);
  assert.deepEqual(eligible(features,"D").map(f=>f.id), ["p1"]);
  assert.deepEqual(compatible(handles.slice(0,2),moves), [{op:"A",pair:["h1","h2"]}]);
});

test("a round trip restores the exact crosscap word, order, paths and time", () => {
  const {features, moves, path} = D.example();
  const active = {features, moves, kind: "arc", paths: {arc: path}, time: 1.75};
  const disk = switchTo(true, active);
  assert.deepEqual(disk.features.map(f => f.id), ["b1", "p1", "p2"]);
  assert.deepEqual(disk.moves, moves.slice(1));
  assert.equal(disk.time, 0);
  assert.equal(eligible(disk.features, "Y").length, 0);
  assert.deepEqual(switchTo(false, disk, active), active);
});

test("compatible edits to a puncture are shared without changing the saved crosscaps", () => {
  const full = D.example();
  const disk = switchTo(true, full);
  disk.features = disk.features.map(f => f.id === "p1" ? {...f, y: -0.6} : f);
  const restored = switchTo(false, disk, full);
  assert.equal(restored.features.find(f => f.id === "p1").y, -0.6);
  assert.deepEqual(restored.features.slice(0, 3), full.features.slice(0, 3));
  assert.equal(full.features.at(-2).y, -0.42);
});

test("overlapping edits keep both valid disks intact", () => {
  const full = D.example();
  const disk = switchTo(true, full);
  disk.features = D.add(disk.features, "puncture", full.features[0].x, full.features[0].y);
  const restored = switchTo(false, disk, full);
  assert.ok(restored.separate);
  assert.deepEqual(restored.features, full.features);
  assert.equal(disk.features.length, 4);
});

test("a bare disk has no move, and a boundary and puncture support only a full twist", () => {
  assert.deepEqual(compatible([], []), []);
  assert.deepEqual(switchTo(true, {features: D.base(), moves: []}).features, []);
  const disk = D.add(D.add([], "boundary", -0.35, 0), "puncture", 0.4, 0);
  assert.deepEqual(compatible(disk, []), [{op: "D", pair: ["b1","p1"]}]);
  assert.deepEqual(eligible(disk,"H-").map(f => f.id), ["p1"]);
});
