// Integral H₁ in feature order. The first rim of each handle contributes
// its CCW meridian, the second the oriented first-to-second B connector.
(function () {
  "use strict";
  const Surface = typeof module === "undefined" ? globalThis.Surface : require("./engine.js");
  const { PI, atan2, hypot } = Math;
  // Charts are only needed when a handle is present. Resolve the disk
  // module lazily because it also calls these routines during compilation.
  const chart = (features, pair) =>
    (typeof module === "undefined" ? globalThis.CrosscapLab : require("./disk.js")).chart(features, pair);
  function handles(features) {
    const result = [];
    for (const [i, f] of features.entries()) {
      if (f.type !== "handle") continue;
      const j = features.findIndex(g => g.id === f.mate);
      if (j < 0 || features[j].mate !== f.id || j === i) throw new RangeError("Unmatched handle rims.");
      if (i < j) result.push({ i, j, pair: [f.id, f.mate] });
    }
    return result;
  }
  function connector(features, handle) {
    return handle.line ??= chart(features, handle.pair).guide[0];
  }

  // A longitude of another handle may pass between the selected marks.
  // Count its signed crossings of the reference chart's center segment.
  // This equals the difference of its planar meridian coefficients after
  // closing it outside the support. It is independent of that closure.
  function intersections(line, patch) {
    let a = patch.toLocal(line[0]), n = 0;
    for (let k = 1; k < line.length; k++) {
      const b = patch.toLocal(line[k]);
      if ((a.y > 0) !== (b.y > 0)) {
        const x = a.x + (b.x - a.x) * a.y / (a.y - b.y);
        if (Math.abs(x) < Surface.d) n += b.y > 0 ? 1 : -1;
      }
      a = b;
    }
    return n;
  }

  function matrix(features, moves) {
    const indices = new Map(features.map((f, i) => [f.id, i]));
    const pairs = handles(features);
    const rows = features.map((_, i) => features.map((_, j) => Number(i === j)));
    for (const { op, pair } of moves) {
      if(op==="R" || op==="R-") {
        if(!Array.isArray(pair) || pair.length!==1 || (pair[0]!=="outer" &&
          !features.some(f=>f.type==="boundary" && f.id===pair[0]))) throw new RangeError("Choose a boundary.");
        continue;
      }
      if (!Array.isArray(pair) || pair.length !== 2) throw new RangeError("Choose two features.");
      const [i, j] = pair.map(id => indices.get(id));
      const extra = weight => {
        const result = features.map(() => 0);
        let patch;
        for (const h of pairs) {
          if (h.i === i || h.i === j) continue;
          patch ??= chart(features, pair);
          const n = weight * intersections(connector(features, h), patch);
          if (n) for (let k = 0; k < result.length; k++) result[k] += n * rows[h.j][k];
        }
        return result;
      };
      if (op === "A" || op === "A-" || op === "B" || op === "B-") {
        const h = pairs.find(h => (h.i === i && h.j === j) || (h.i === j && h.j === i));
        if (!h) throw new RangeError("Select both rims of one handle.");
        const sign = op.length === 1 ? 1 : -1;
        const a = rows[h.i], b = rows[h.j];
        if (op[0] === "A") rows[h.i] = a.map((v, k) => v - sign * b[k] || 0);
        else {
          const correction = extra(1);
          rows[h.j] = b.map((v, k) => v + sign * (a[k] + correction[k]) || 0);
        }
        continue;
      }
      if (op === "D" || op === "D-") {
        if (i === j || ![i, j].every(k => ["puncture", "boundary"].includes(features[k]?.type))) {
          throw new RangeError("A planar twist requires two distinct punctures or inner boundaries.");
        }
        // A separating twist fixes every meridian in integral H₁.
        continue;
      }
      if (op === "H" || op === "H-") {
        if (i === j || features[i]?.type !== "puncture" || features[j]?.type !== "puncture") {
          throw new RangeError("A half twist requires two distinct punctures");
        }
        const correction = extra(1);
        [rows[i], rows[j]] = [rows[j].map((v, k) => v - correction[k]),
          rows[i].map((v, k) => v + correction[k])];
        continue;
      }
      if (i === j || features[i]?.type !== "crosscap" || features[j]?.type !== "crosscap") {
        throw new RangeError("A move requires two distinct crosscaps");
      }
      // Left multiplication in playback order. The indices are fixed slots,
      // even if an earlier exchange moved the labels on the diagram.
      const [a, b] = [rows[i], rows[j]], correction = extra(2);
      const combine = ([x, y], row) => a.map((v, k) =>
        x * (v + correction[k]) + y * b[k] - (row === 0 ? correction[k] : 0) || 0);
      [rows[i], rows[j]] = Surface.matrix([op]).map(combine);
    }
    return rows;
  }

  function coordinates(features, pieces, kind) {
    const start = pieces[0][0], end = pieces.at(-1).at(-1);
    const onOuter = p => Math.abs(hypot(p.x, p.y) - 1) < 1e-9;
    if (kind === "arc" && !(onOuter(start) && onOuter(end))) return null;

    const pairs = handles(features);
    // Complete a jump in the plane by reversing one copy of the reference
    // longitude (or adding it for the inverse jump). The two short rim
    // arcs turn by the same angle because the seam reverses orientation.
    const jumps = new Map();
    const longitudinal = features.map(() => 0);
    if (pairs.length) for (const [i, line] of pieces.entries()) {
      if (kind === "arc" && i === pieces.length - 1) break;
      const a = line.at(-1), b = pieces[(i + 1) % pieces.length][0];
      if (Surface.distance(a, b) < 1e-5) continue;
      for (const h of pairs) {
        const left = features[h.i], right = features[h.j];
        const forward = Math.abs(Surface.distance(a, left) - left.r) < 1e-5;
        const f = forward ? left : right, g = forward ? right : left;
        if (Math.abs(Surface.distance(a, f) - f.r) > 1e-5 || Math.abs(Surface.distance(b, g) - g.r) > 1e-5) continue;
        const path = connector(features, h);
        const from = forward ? path[0] : path.at(-1), to = forward ? path.at(-1) : path[0];
        const dx = a.x - f.x, dy = a.y - f.y, ux = from.x - f.x, uy = from.y - f.y;
        const rotation = atan2(dx * uy - dy * ux, dx * ux + dy * uy);
        jumps.set(i, { from, to, f, g, rotation });
        longitudinal[h.j] += forward ? -1 : 1;
        break;
      }
    }
    const values = features.map(f => {
      const core = f.type === "crosscap";
      function turn(a, b) {
        const x = a.x - f.x, y = a.y - f.y;
        const u = b.x - f.x, v = b.y - f.y;
        return atan2(x * v - y * u, x * u + y * v);
      }

      let angle = 0;
      for (const [i, line] of pieces.entries()) {
        for (let j = 1; j < line.length; j++) angle += turn(line[j - 1], line[j]);
        if (i === pieces.length - 1 && kind === "arc") {
          // The outer circle subtends a strictly increasing angle at every
          // interior center. This exact CCW closure also works near the rim.
          const delta = turn(end, start);
          angle += delta < 0 ? delta + 2 * PI : delta;
          continue;
        }
        const a = line.at(-1), b = pieces[(i + 1) % pieces.length][0];
        const jump = jumps.get(i);
        if (jump) {
          angle += f === jump.f ? jump.rotation : turn(a, jump.from);
          angle += f === jump.g ? jump.rotation : turn(jump.to, b);
          continue;
        }
        // A jump's midpoint identifies the crosscap. Its own antipodes
        // coincide in the quotient. Other centers see a diameter chord.
        if (core && hypot((a.x + b.x) / 2 - f.x, (a.y + b.y) / 2 - f.y) < f.r / 2) continue;
        angle += turn(a, b);
      }
      for (const h of pairs) {
        if (!longitudinal[h.j]) continue;
        const path = connector(features, h);
        for (let j = 1; j < path.length; j++) angle -= longitudinal[h.j] * turn(path[j - 1], path[j]);
      }
      return Math.round(angle / (core ? PI : 2 * PI)) || 0;
    });
    for (const { i, j } of pairs) {
      values[i] -= values[j];
      values[j] = longitudinal[j];
    }
    return values;
  }

  const Homology = { matrix, coordinates };
  if (typeof module !== "undefined") module.exports = Homology;
  else globalThis.Homology = Homology;
})();
