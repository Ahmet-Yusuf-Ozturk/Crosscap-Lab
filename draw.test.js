const test = require("node:test");
const assert = require("node:assert/strict");
const { d, r, distance, valid, subdivide, trace, frame, presets, point } = require("./engine.js");
const { next, validate } = require("./draw.js");

function draw(kind, ...clicks) {
  return drawWith(undefined, kind, ...clicks);
}

function drawWith(features, kind, ...clicks) {
  let state = { pieces: [], done: false };
  for (const [x, y] of clicks) {
    assert.equal(state.done, false);
    state = next(kind, state.pieces, { x, y }, features);
    assert.ifError(state.error);
  }
  if (state.done) assert.equal(validate(kind, state.pieces, features), "");
  return state;
}

function near(p, x, y) {
  assert.ok(distance(p, { x, y }) < 1e-10);
}

test("an arc snaps each endpoint radially and can end outside the disk", () => {
  assert.ok(next("arc", [], { x: 0.001, y: 0 }).error);
  const state = draw("arc", [0.3, 0.4], [0, 0], [0, -1.4]);
  assert.ok(state.done);
  near(state.pieces[0][0], 0.6, 0.8);
  near(state.pieces[0][1], 0, 0);
  near(state.pieces[0][2], 0, -1);
  assert.ok(draw("arc", [0, -1], [0, 0.96]).done);
});

test("each click stops at the nearest seam in either direction", () => {
  for (const s of [-1, 1]) {
    const end = [-s, 0];
    const state = draw("arc", [s, 0], end, end, end);
    assert.ok(state.done);
    const [a, b, c] = state.pieces;
    near(a[1], s * (d + r), 0);
    near(b[0], s * (d - r), 0);
    near(b[1], -s * (d - r), 0);
    near(c[0], -s * (d + r), 0);
    near(c[1], -s, 0);
  }
});

test("oblique crossings end precisely on the rim and resume at its antipode", () => {
  const { pieces, done } = draw("curve", [-0.8, 0.2], [-0.35, 0.1]);
  assert.equal(done, false);
  const p = pieces[0][1];
  assert.ok(Math.abs(distance(p, { x: -d, y: 0 }) - r) < 1e-12);
  assert.ok(Math.abs((p.x + 0.8) * 0.1 + (p.y - 0.2) * 0.45) < 1e-12);
  near(pieces[1][0], -2 * d - p.x, -p.y);
});

test("an exact seam click crosses, and the next segment must leave the disk hole", () => {
  const { pieces } = draw("arc", [-1, 0], [-d - r, 0]);
  assert.equal(pieces.length, 2);
  const inward = next("arc", pieces, { x: -d, y: 0 });
  assert.ok(inward.error);
  assert.equal(inward.pieces, pieces);
  assert.equal(inward.done, false);
  assert.ifError(next("arc", pieces, { x: 0, y: 0 }).error);
});

test("a tangent touches the rim without crossing it", () => {
  assert.equal(draw("curve", [-0.8, r], [0.8, r]).pieces.length, 1);
  assert.equal(draw("curve", [-0.8, r - 1e-6], [0.8, r - 1e-6]).pieces.length, 2);
});

test("a curve started on a rim can close at its antipode", () => {
  const { done, pieces } = draw("curve", [-d, r], [-d, 0.4], [0, 0.4],
    [0, -0.4], [-d, -0.4], [-d, r]);
  assert.ok(done);
  assert.equal(pieces.length, 1);
  near(pieces[0].at(-1), -d, -r);
});

test("a curve cannot start inside a hole, leave the disk, or close prematurely", () => {
  assert.ok(next("curve", [], { x: -d, y: 0 }).error);
  const { pieces } = draw("curve", [0, 0], [0, 0.4]);
  for (const y of [1.2, 0.01, 0.4, NaN]) {
    const result = next("curve", pieces, { x: 0, y });
    assert.ok(result.error);
    assert.equal(result.pieces, pieces);
  }
});

test("a closing click can hit a seam first, then snap back to the exact start", () => {
  const { pieces, done } = draw("curve", [-d, 0.4], [0, 0.4], [0, -0.4],
    [-d, -0.4], [-d, 0.4], [-d + 0.02, 0.38]);
  assert.ok(done);
  near(pieces[0].at(-1), -d, -r);
  near(pieces[1][0], -d, r);
  assert.deepEqual(pieces[1].at(-1), pieces[0][0]);
  const samples = subdivide(pieces);
  assert.ok(samples.every(line => line.every(q => valid(q.p))));
  assert.ok(trace(samples, frame(["Y"])).every(line => line.every(valid)));
});

test("successful clicks never alter history or retain a mutable cursor", () => {
  const cursor = { x: 0, y: 0.3 };
  const { pieces } = next("curve", [], cursor);
  Object.freeze(pieces[0][0]);
  Object.freeze(pieces[0]);
  Object.freeze(pieces);
  cursor.y = 0.6;
  const result = next("curve", pieces, cursor);
  cursor.y = 0.8;
  assert.deepEqual(pieces, [[{ x: 0, y: 0.3 }]]);
  assert.deepEqual(result.pieces, [[{ x: 0, y: 0.3 }, { x: 0, y: 0.6 }]]);
});

const puncture = Object.freeze({ id: "p1", type: "puncture", x: 0, y: 0, r: 0 });
const hole = Object.freeze({ id: "b1", type: "boundary", x: 0.45, y: 0.2, r: 0.1 });
const cap = Object.freeze({ id: "c1", type: "crosscap", x: -0.38, y: 0.2, r: 0.14 });
const layout = Object.freeze([puncture, hole, cap]);

test("all original presets validate on their disk, including implicit closing jumps", () => {
  for (const kind of ["arc", "curve"]) {
    for (const { pieces, name } of presets[kind]) assert.equal(validate(kind, pieces), "", name);
  }
  assert.ok(validate("arc", presets.arc[2].pieces, []));
  assert.ok(validate("arc", presets.arc[3].pieces, [puncture]));
  assert.ok(validate("curve", presets.curve[1].pieces, [cap]));
});

test("an explicitly empty layout has no holes or seams", () => {
  const { pieces, done } = drawWith([], "arc", [-1, 0], [1, 0]);
  assert.ok(done);
  assert.equal(pieces.length, 1);
  assert.match(validate("arc", pieces), /crosscap/i);
});

test("arcs snap from punctures to inner boundaries and back", () => {
  const { pieces, done } = drawWith(layout, "arc", [0.02, 0.01], [0.34, 0.2]);
  assert.ok(done);
  near(pieces[0][0], 0, 0);
  near(pieces[0][1], 0.35, 0.2);
  const reverse = drawWith(layout, "arc", [0.33, 0.2], [0, 0.03]);
  assert.ok(reverse.done);
  near(reverse.pieces[0][0], 0.35, 0.2);
  near(reverse.pieces[0][1], 0, 0);
  const loop = drawWith(layout, "arc", [0, 0], [0, -0.35], [0.25, -0.23], [0, 0]);
  assert.ok(loop.done);
});

test("the nearest eligible target wins over other targets within snap distance", () => {
  const p = { ...puncture, x: 0.95 };
  near(drawWith([p], "arc", [0.96, 0]).pieces[0][0], 0.95, 0);
  near(drawWith([p], "arc", [0.99, 0]).pieces[0][0], 1, 0);
});

test("a click inside an ordinary hole finishes an arc on its near side", () => {
  const state = drawWith(layout, "arc", [0.45, Math.sqrt(1 - 0.45 ** 2)], [0.45, 0.16]);
  assert.ok(state.done);
  near(state.pieces[0][1], 0.45, 0.3);
  const start = drawWith(layout, "arc", [0.45, 0.3]).pieces;
  assert.ok(next("arc", start, point(0.45, -0.3), layout).error);
});

test("curves cannot start at, pass through or touch boundaries and punctures", () => {
  for (const p of [point(0, 1), point(0.45, 0.3), point(0.45, 0.2), point(0, 0)]) {
    assert.ok(next("curve", [], p, layout).error);
  }
  for (const [a, b] of [
    [point(0, -0.4), point(0, 0.5)],
    [point(0.45, -0.4), point(0.45, 0.5)],
    [point(0.1, 0.3), point(0.8, 0.3)],
    [point(0, -0.4), point(0, -1)],
    [point(0.1, 0.2), point(0.35, 0.2)]
  ]) {
    const pieces = [[a]];
    const rejected = next("curve", pieces, b, layout);
    assert.ok(rejected.error);
    assert.equal(rejected.pieces, pieces);
  }
  assert.ifError(next("curve", [[point(0.0001, -0.4)]], point(0.0001, 0.5), layout).error);
});

test("a segment cannot pass through a puncture or boundary to a farther endpoint", () => {
  const start = drawWith(layout, "arc", [0, -1]).pieces;
  assert.match(next("arc", start, point(0, 1), layout).error, /puncture/i);
  const throughHole = drawWith(layout, "arc", [0.45, Math.sqrt(1 - 0.45 ** 2)]).pieces;
  assert.match(next("arc", throughHole, point(0.45, -Math.sqrt(1 - 0.45 ** 2)), layout).error, /boundary/i);
});

test("a displaced crosscap is traversed before a farther obstacle", () => {
  const x = Math.sqrt(1 - 0.2 ** 2);
  const { pieces, done } = drawWith(layout, "arc", [-x, 0.2], [x, 0.2]);
  assert.equal(done, false);
  near(pieces[0][1], -0.52, 0.2);
  near(pieces[1][0], -0.24, 0.2);
  assert.match(next("arc", pieces, point(x, 0.2), layout).error, /boundary/i);
  const result = next("arc", pieces, hole, layout);
  assert.ok(result.done);
  near(result.pieces[1][1], 0.35, 0.2);
  assert.equal(validate("arc", result.pieces, layout), "");
  assert.ok(validate("arc", result.pieces, [{ ...cap, y: 0.23 }, hole]));
});

test("validation checks interior contacts, closing pairs, malformed paths and endpoints", () => {
  const start = point(-1, 0), end = point(1, 0);
  for (const path of [[], [[]], [[start]], [[start, null]], [[start, point(0.4, 0.6)]],
    [[start, point(0, 0), end]], [[start, end]], [[start, point(0, 1), end]],
    [[start, point(0, -0.3)], [point(0.2, 0.1), end]]]) {
    assert.ok(validate("arc", path, layout));
  }
  assert.ok(validate("curve", [[point(-0.2, -0.3), point(0, -0.4), point(0.3, -0.2)]], layout));
  const loop = drawWith(layout, "curve", [-0.38, 0.34], [-0.38, 0.5], [-0.72, 0.5],
    [-0.72, -0.1], [-0.38, -0.1], [-0.38, 0.06]);
  assert.ok(loop.done);
  assert.ok(validate("curve", loop.pieces, []));
});
