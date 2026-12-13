// Three-strand braids modulo full twists of the outer boundary.
// The matrix is an SL(2,Z) lift of the projective action, distinct from
// the 3-by-3 action on the homology of the punctured disk.
(function () {
  "use strict";

  function classify(features, moves) {
    if (!Array.isArray(features) || features.length !== 3 || !Array.isArray(moves)) return null;
    for (const f of features) {
      if (f?.type !== "puncture" || f.r !== 0 || typeof f.id !== "string" || !f.id ||
          !Number.isFinite(f.x) || !Number.isFinite(f.y) || f.y !== features[0].y) return null;
    }
    const row = features.slice().sort((f, g) => f.x - g.x);
    const slot = new Map(row.map((f, i) => [f.id, i]));
    if (slot.size !== 3 || row[0].x === row[1].x || row[1].x === row[2].x) return null;

    // Left and right half twists are [[1,1],[0,1]] and [[1,0],[-1,1]].
    // This swaps the generators in Kin, Nakamura & Ogawa, "Lissajous
    // 3-braids", (3.4). The two conventions are conjugate in PSL(2,Z).
    // Columns are acted on in playback order, so each step multiplies on
    // the left. A twist about a pair of punctures is two half twists.
    let a = 1, b = 0, c = 0, d = 1;
    for (const move of moves) {
      if (!["H", "H-", "D", "D-"].includes(move?.op) ||
          !Array.isArray(move.pair) || move.pair.length !== 2) return null;
      const [i, j] = move.pair.map(id => slot.get(id));
      if (Math.abs(i - j) !== 1) return null;
      const n = (move.op[0] === "D" ? 2 : 1) * (move.op.endsWith("-") ? -1 : 1);
      if (Math.min(i, j) === 0) {
        a += n * c;
        b += n * d;
      } else {
        c -= n * a;
        d -= n * b;
      }
      // Imported SDK words can exceed the editor's twelve-step limit.
      if (![a, b, c, d].every(Number.isSafeInteger)) return null;
    }

    const trace = a + d, t = Math.abs(trace);
    if (!Number.isSafeInteger(trace)) return null;
    // Both I and -I are the identity in PSL(2,Z). Other matrices with
    // |trace| = 2 are parabolic and preserve an essential curve.
    const central = b === 0 && c === 0 && a === d;
    const type = central || t < 2 ? "Periodic" : t === 2 ? "Reducible" : "Pseudo-Anosov";
    const stretch = t > 2 ? (t + Math.sqrt(t * t - 4)) / 2 : null;
    return { type, matrix: [[a, b], [c, d]], trace, stretch };
  }

  function example() {
    const features = [-0.62, 0, 0.62].map((x, i) =>
      ({ id: "p" + (i + 1), type: "puncture", x, y: 0, r: 0 }));
    const moves = [{ op: "H", pair: ["p1", "p2"] }, { op: "H-", pair: ["p2", "p3"] }];
    const x = -0.31, y = Math.sqrt(1 - x * x);
    const path = { kind: "arc", name: "Left divider", pieces: [[{ x, y: -y }, { x, y }]] };
    return { version: 1, features, moves, path, time: 0 };
  }

  if (typeof module !== "undefined") module.exports = { classify, example };
  else globalThis.ThreeBraid = { classify, example };
})();
