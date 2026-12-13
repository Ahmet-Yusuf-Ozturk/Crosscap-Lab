const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PI, TAU, d, r, w, rigid, centers, point, radius, distance, rotate, rim, antipode,
  valid, band, chart, expand, frame, prepare, transform, subdivide, trace, presets,
  matrix, homology: coordinates
} = require("./engine.js");

const near = (x, y, eps = 1e-8) =>
  assert.ok(Math.abs(x - y) < eps, `${x} differs from ${y} by at least ${eps}`);
const image = (p, state) => transform(prepare(p), state);
const caps = angle => centers.map(c => rotate(point(c, 0), angle));

// Two representatives may coincide in the plane or be antipodal on a moving rim.
function samePoint(a, b, holes = caps(0), eps = 1e-8) {
  if (distance(a, b) < eps) return;
  const c = holes.find(h => Math.abs(distance(a, h) - r) < eps);
  assert.ok(c, `Unexpected break at (${a.x}, ${a.y})`);
  near(distance(b, point(2 * c.x - a.x, 2 * c.y - a.y)), 0, eps);
}

test("both halves of the annulus are embedded, invertible and inside the rigid disk", () => {
  for (let i = 0; i <= 24; i++) {
    const t = w * (i / 12 - 1);
    for (let j = -32; j <= 96; j++) {
      const u = j * PI / 32;
      const p = band(u, t);
      assert.ok(valid(p) && radius(p) < rigid);
      const q = chart(p);
      assert.ok(q);
      near(q.t, t);
      near(Math.cos(q.u - u), 1);
      near(Math.sin(q.u - u), 0);
      samePoint(rotate(p, PI), band(u + PI, -t));
    }
    for (const seam of [0, PI]) samePoint(band(seam - 1e-10, t), band(seam, t));
  }
  assert.equal(chart(point(0, 0)), null);
  assert.equal(chart(point(0, 0.9)), null);
  assert.equal(valid(point(d, 0)), false);
  assert.equal(valid(point(0, 1.01)), false);
});

test("playback order, inverse phases, cut timing and clamping", () => {
  assert.deepEqual(expand(["Y", "Y-"]), [
    { type: "T", sign: 1, index: 0 }, { type: "U", sign: 1, index: 0 },
    { type: "U", sign: -1, index: 1 }, { type: "T", sign: -1, index: 1 }
  ]);
  assert.throws(() => expand(["constructor"]), RangeError);
  assert.deepEqual(frame(["Y"], -1), frame(["Y"], 0));
  assert.deepEqual(frame(["Y"], 8), frame(["Y"]));
  assert.equal(frame(["Y"], 0).cut, false);
  assert.equal(frame(["Y"], 0.5).cut, true);
  assert.equal(frame(["Y"], 1).cut, false);
  assert.equal(frame(["Y-"], 1.5).cut, true);
  near(frame(["Y-"], 0.5).angle, -PI / 2);
});

test("every phase fixes the outer boundary and respects all antipodal identifications", () => {
  const word = ["Y", "T-", "U-", "Y-"];
  for (let i = 0; i <= 24; i++) {
    const state = frame(word, i / 4);
    const holes = caps(state.angle);
    for (let j = 0; j < 48; j++) {
      const u = TAU * j / 48;
      const p = point(Math.cos(u), Math.sin(u));
      near(distance(p, image(p, state)), 0);
      for (const c of centers) {
        const a = rim(c, u);
        samePoint(image(a, state), image(antipode(a, c), state), holes);
      }
    }
  }
});

test("a complete twist shears by one turn, fixes the support edges and reverses under U", () => {
  for (const u of [0, 0.68, PI, 4.8]) {
    for (let i = 0; i <= 20; i++) {
      const t = w * (i / 10 - 1);
      const p = band(u, t);
      const f = i / 20;
      const shift = TAU * f * f * (3 - 2 * f);
      samePoint(image(p, frame(["T"])), band(u - shift, t));
      samePoint(image(p, frame(["T-"])), band(u + shift, t));
      samePoint(image(p, frame(["U-", "T", "U"])), band(u + shift, t));
      if (i === 0 || i === 20) samePoint(image(p, frame(["T"], 0.6)), p);
    }
  }
});

test("the cut opens on α, slips in opposite directions and closes on completion", () => {
  const u = 0.71;
  const before = band(u, -1e-9), after = band(u, 1e-9);
  for (const sign of [1, -1]) {
    const word = [sign > 0 ? "T" : "T-"];
    const half = frame(word, 0.5);
    near(distance(image(before, half), band(u - sign * PI / 2, 0)), 0, 1e-7);
    near(distance(image(after, half), band(u + sign * PI / 2, 0)), 0, 1e-7);
    near(distance(image(before, frame(word)), image(after, frame(word))), 0, 1e-7);
  }
});

test("Y² = U² is a full boundary twist and acts nontrivially in the collar", () => {
  for (let i = 0; i <= 20; i++) {
    const f = i / 20;
    const p = point(rigid + (1 - rigid) * f, 0);
    const expected = rotate(p, TAU * (1 - f * f * (3 - 2 * f)));
    for (const op of ["U", "Y"]) near(distance(image(p, frame([op, op])), expected), 0);
  }
  for (const p of [point(0, 0.1), band(2, -w / 3), rim(d, PI / 2)]) {
    samePoint(image(p, frame(["Y", "Y"])), p);
    samePoint(image(p, frame(["U", "U"])), p);
  }
});

test("normal form agrees with successive maps and a reversed word undoes them", () => {
  const word = ["U-", "Y", "T-", "U", "U", "Y-", "T", "T"];
  const inverse = word.slice().reverse().map(op => op.endsWith("-") ? op[0] : op + "-");
  for (const p of [band(0, 0), band(1, -w / 2), band(5, w / 3), point(0.73, -0.2), rim(d, 1.12)]) {
    const sequential = word.reduce((p, op) => image(p, frame([op])), p);
    const result = image(p, frame(word));
    samePoint(sequential, result);
    samePoint(image(result, frame(inverse)), p);
  }
  for (const op of ["T", "U", "Y"]) {
    assert.deepEqual(frame([op, op + "-"]), frame([]));
    assert.deepEqual(frame([op + "-", op]), frame([]));
  }
});

test("partial steps after odd and negative prefixes use the current coordinates", () => {
  for (const prefix of [["U-"], ["Y"], ["U", "T", "U"]]) {
    for (const op of ["T", "U-"]) {
      for (const p of [band(1.1, w / 3), band(5.3, -w / 4), point(0.72, -0.2)]) {
        const time = expand(prefix).length + 0.35;
        const expected = image(image(p, frame(prefix)), frame([op], 0.35));
        near(distance(image(p, frame([...prefix, op], time)), expected), 0);
      }
    }
  }
});

function checkPath(lines, closed, state) {
  assert.ok(lines.length > 0);
  const holes = caps(state.angle);
  for (const [i, line] of lines.entries()) {
    assert.ok(line.length >= 2);
    for (const [j, p] of line.entries()) {
      assert.ok(radius(p) <= 1 + 1e-9);
      for (const c of holes) assert.ok(distance(c, p) >= r - 1e-9);
      if (j) assert.ok(distance(line[j - 1], p) < 0.025, "chord across a seam or cut");
    }
    if (closed || i + 1 < lines.length) {
      const a = line.at(-1), b = lines[(i + 1) % lines.length][0];
      if (state.cut && [a, b].every(p => Math.abs(chart(p)?.t) < 1e-6)) continue;
      samePoint(a, b, holes, 1e-5);
    }
  }
  if (!closed) {
    near(radius(lines[0][0]), 1);
    near(radius(lines.at(-1).at(-1)), 1);
  }
}

test("all presets stay on the surface, with only legal breaks and fixed arc endpoints", () => {
  const word = ["Y", "T-", "Y-", "U-"];
  const states = Array.from({ length: 13 }, (_, i) => frame(word, i / 2));
  states.push(frame(Array(12).fill("T")), frame(Array(12).fill("U-")));
  for (const [kind, list] of Object.entries(presets)) {
    for (const { pieces } of list) {
      const prepared = subdivide(pieces);
      checkPath(prepared.map(line => line.map(q => q.p)), kind === "curve", frame([]));
      for (const state of states) {
        const lines = trace(prepared, state);
        checkPath(lines, kind === "curve", state);
        if (kind === "arc") {
          near(distance(lines[0][0], pieces[0][0]), 0);
          near(distance(lines.at(-1).at(-1), pieces.at(-1).at(-1)), 0);
        }
      }
    }
  }
});

test("α itself stays on one lip of the cut during adaptive refinement", () => {
  const alpha = presets.curve.find(c => c.name.includes("α"));
  const prepared = subdivide(alpha.pieces, 0.001);
  for (const t of [0.1, 0.5, 0.85]) {
    const state = frame(["T"], t);
    const lines = trace(prepared, state);
    checkPath(lines, true, { ...state, cut: false });
    for (const line of lines) for (const p of line) near(chart(p).t, 0);
  }
});

// Integral H₁ coordinates in the counterclockwise core basis, measured from
// the rendered polylines. Each half-turn contributes one. At the other cap
// close the gap by a chord, which stays clear of the center being measured.
function homology(lines) {
  return centers.map(c => {
    const turn = (a, b) => Math.atan2(
      (a.x - c) * b.y - (b.x - c) * a.y, (a.x - c) * (b.x - c) + a.y * b.y
    );
    let total = 0;
    for (const [i, line] of lines.entries()) {
      for (let j = 1; j < line.length; j++) total += turn(line[j - 1], line[j]);
      const a = line.at(-1), b = lines[(i + 1) % lines.length][0];
      if (a.x * c < 0 || distance(a, b) < 1e-5) total += turn(a, b);
    }
    return total / PI;
  });
}

test("the traced one-sided loop detects the integer action, including the sign of the slide", () => {
  const loop = subdivide(presets.curve.find(c => c.name === "One-sided loop").pieces);
  for (const [word, a, b] of [
    [[], 1, 0], [["U"], 0, 1], [["T"], 0, -1], [["T-"], 2, 1],
    [["Y"], -1, 0], [["Y-"], -1, 0], [["U", "Y"], 2, 1], [Array(12).fill("T"), -11, -12]
  ]) {
    const [x, y] = homology(trace(loop, frame(word)));
    near(x, a, 1e-5);
    near(y, b, 1e-5);
  }
});

test("the homology readout agrees with traced images, including the chosen arc closure", () => {
  assert.deepEqual(matrix(["U"]), [[0, 1], [1, 0]]);
  assert.deepEqual(matrix(["Y"]), [[-1, 2], [0, 1]]);
  assert.deepEqual(matrix(["T", "T-"]), [[1, 0], [0, 1]]);
  for (const [kind, paths] of Object.entries(presets)) {
    for (const { pieces } of paths) {
      const [a, b] = coordinates(pieces, kind);
      const prepared = subdivide(pieces);
      for (const word of [["U"], ["T"], ["Y-"], ["Y", "U-", "T-"], ["T", "U", "T"]]) {
        const image = trace(prepared, frame(word));
        const expected = matrix(word).map(([x, y]) => x * a + y * b || 0);
        assert.deepEqual(coordinates(image, kind), expected);
      }
    }
  }
});
