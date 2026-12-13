// Unit disk in Cartesian coordinates (y up). Each inner rim is a quotient
// circle: the two antipodal representatives denote the same surface point.
(function () {
  "use strict";
  const { sample } = typeof module === "undefined" ? globalThis.Shear : require("./physics.js");
  const { PI, cos, sin, sqrt, atan2, hypot, abs } = Math;
  const TAU = 2 * PI;
  const d = 0.365, r = 0.17, w = 0.11;
  const rigid = 0.62; // exceeds d + w + sqrt(r² - w²), the extent of the twist
  const centers = [-d, d];
  const smooth = t => t * t * (3 - 2 * t);
  const point = (x, y) => ({ x, y });
  const radius = p => hypot(p.x, p.y);
  const distance = (a, b) => hypot(a.x - b.x, a.y - b.y);
  const rotate = (p, a) => point(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
  const rim = (c, a) => point(c + r * cos(a), r * sin(a));
  const antipode = (p, c) => point(2 * c - p.x, -p.y);
  const valid = p => radius(p) <= 1 + 1e-9 && centers.every(c => hypot(p.x - c, p.y) >= r - 1e-9);

  // The upper and lower halves of a single annulus. Its longitudinal
  // coordinate u jumps between representatives at integer multiples of π.
  function band(u, t) {
    u = (u % TAU + TAU) % TAU;
    const side = u < PI ? 1 : -1;
    const R = d - side * t;
    return point(-R * cos(u), side * sqrt(r * r - t * t) + R * sin(u));
  }

  function chart(p) {
    const y = abs(p.y), x = p.x;
    const h = sqrt(r * r - w * w);
    if (y < h - 1e-10 || abs(x) > d + w + 1e-10) return null;
    const rho = hypot(x, y - h);
    if (abs(rho - d) > w + 1e-10) return null;
    // |d/dt sqrt(r²-t²)| < 1 on the band, so these arcs are nested.
    let lo = -w, hi = w;
    for (let i = 0; i < 34; i++) {
      const mid = (lo + hi) / 2;
      const dy = y - sqrt(r * r - mid * mid);
      if (x * x + dy * dy < (d - mid) ** 2) lo = mid;
      else hi = mid;
    }
    let t = (lo + hi) / 2;
    if (abs(t) < 1e-10) t = 0;
    const v = y - sqrt(r * r - t * t);
    if (v < -1e-9) return null;
    const side = p.y > 0 ? 1 : -1;
    return { u: atan2(Math.max(0, v), -x * side) + (side < 0 ? PI : 0), t: side * t };
  }

  // A word is written in playback order. Y = U after T, with the inverse
  // reversing BOTH the order and the signs of the elementary operations.
  const phases = { U: ["U"], "U-": ["U-"], T: ["T"], "T-": ["T-"],
    Y: ["T", "U"], "Y-": ["U-", "T-"] };
  function expand(word) {
    return word.flatMap((op, index) => {
      if (!Object.hasOwn(phases, op)) throw new RangeError("Unknown generator " + op);
      return phases[op].map(s => ({ type: s[0], sign: s.length === 1 ? 1 : -1, index }));
    });
  }

  // Completed prefix in normal form U^k T^j, plus at most one active
  // elementary deformation. This avoids re-sampling after each generator.
  function frame(word, time = Infinity) {
    const steps = expand(word);
    time = Math.min(steps.length, Math.max(0, time));
    let k = 0, j = 0;
    for (let i = 0; i < Math.floor(time); i++) {
      const { type, sign } = steps[i];
      if (type === "U") k += sign;
      else j += k % 2 ? -sign : sign;
    }
    const active = steps[Math.floor(time)];
    const progress = time % 1;
    const du = active?.type === "U" ? active.sign : 0;
    const dt = active?.type === "T" ? active.sign * (k % 2 ? -1 : 1) : 0;
    const angle = PI * (k + du * sample(progress, 0));
    return { k, j, progress, du, dt, angle, cut: !!(dt && progress) };
  }

  function prepare(p) {
    const a = chart(p);
    const collar = smooth(Math.min(1, Math.max(0, (radius(p) - rigid) / (1 - rigid))));
    if (!a) return { p, collar };
    const f = smooth((a.t + w) / (2 * w));
    return { p, collar, u: a.u, t: a.t, sign: a.t < 0 ? -1 : 1, dist: abs(2 * f - 1) };
  }

  function transform(q, state) {
    const { k, j, progress, du, dt, angle } = state;
    if (q.collar === 1) return q.p;
    let p = q.p;
    if (q.u !== undefined && (j || dt * progress)) {
      // Split at t=0. The two sides of the cut slip in opposite directions,
      // meeting after one whole relative turn. Support edges stay fixed.
      const slip = j * (1 - q.dist) + dt * sample(progress, q.dist);
      p = band(q.u + q.sign * PI * slip, q.t);
    }
    if (q.collar === 0) return angle ? rotate(p, angle) : p;
    return rotate(p, PI * (k * (1 - q.collar) + du * sample(progress, q.collar)));
  }

  // A path is a list of planar pieces separated by antipodal jumps.
  function interpolate(a, b, t) {
    // Keep a sampled subarc of the cut on the cut itself. A Euclidean
    // chord would slip to one side, creating false breaks in the preview.
    if (a.t === 0 && b.t === 0 && abs(b.u - a.u) < 0.02) {
      const u = a.u + (b.u - a.u) * t;
      return prepare(band(u, 0));
    }
    return prepare(point(a.p.x + (b.p.x - a.p.x) * t, a.p.y + (b.p.y - a.p.y) * t));
  }
  function subdivide(pieces, spacing = 0.003) {
    if (!(spacing > 0)) throw new RangeError("Spacing must be positive");
    return pieces.map(piece => {
      const result = [prepare(piece[0])];
      for (let i = 1; i < piece.length; i++) {
        const a = result.at(-1), b = prepare(piece[i]);
        const n = Math.ceil(distance(a.p, b.p) / spacing);
        for (let l = 1; l < n; l++) result.push(interpolate(a, b, l / n));
        result.push(b);
      }
      return result;
    });
  }

  // Refine in the source chart. In particular do not join the ends of a
  // seam crossing or a moving cut by a spurious chord in the plane.
  function trace(pieces, state, chart = null) {
    const result = [];
    let line;
    let count = 0;
    // With a local chart, test curvature after projecting back to the
    // common disk. A short chord can still cut across a neighboring strand.
    const worldPoint = (q, x) => !chart ? x : x === q.p && q.world ? q.world : chart.toWorld(x);
    function edge(a, b, x, y, X, Y, depth) {
      if (chart && ++count > 240000) throw new RangeError("This path is too dense to resolve. Shorten the sequence or simplify the path.");
      // The input was already sampled in the world disk. The coordinate
      // extension beyond a local support can stretch a short edge arbitrarily.
      if (chart && a.world && b.world && a.collar === 1 && b.collar === 1) {
        line.push(Y);
        return;
      }
      const dxy = distance(x, y);
      const twist = a.sign && b.sign && abs(a.dist - b.dist) * (abs(state.j) + abs(state.dt));
      const winding = abs(a.collar - b.collar) * (abs(state.k) + abs(state.du));
      const cut = state.cut && a.sign && b.sign && a.sign !== b.sign;
      let split = dxy > 0.012 || twist > 0.1 || winding > 0.1 || cut;
      let mid, z, Z;
      if (chart && a.world && b.world && depth < 20 && (split || x !== a.p || y !== b.p)) {
        const world = point((a.world.x + b.world.x) / 2, (a.world.y + b.world.y) / 2);
        mid = prepare(chart.toLocal(world));
        mid.world = world;
        z = transform(mid, state);
        Z = worldPoint(mid, z);
        const dx = Y.x - X.x, dy = Y.y - X.y, ux = Z.x - X.x, uy = Z.y - X.y;
        const squared = dx * dx + dy * dy;
        const t = squared ? Math.max(0, Math.min(1, (ux * dx + uy * dy) / squared)) : 0;
        split ||= squared > 0.003 ** 2 || (ux - t * dx) ** 2 + (uy - t * dy) ** 2 > chart.tolerance ** 2;
      }
      if (depth < 20 && split) {
        if (!mid) {
          mid = interpolate(a, b, 0.5);
          z = transform(mid, state);
          Z = worldPoint(mid, z);
        }
        edge(a, mid, x, z, X, Z, depth + 1);
        edge(mid, b, z, y, Z, Y, depth + 1);
      } else if (dxy > 0.025 || cut) {
        line = [Y];
        result.push(line);
      } else {
        line.push(Y);
      }
    }
    for (const piece of pieces) {
      let x = transform(piece[0], state);
      let X = worldPoint(piece[0], x);
      line = [X];
      result.push(line);
      for (let i = 1; i < piece.length; i++) {
        const y = transform(piece[i], state);
        const Y = worldPoint(piece[i], y);
        edge(piece[i - 1], piece[i], x, y, X, Y, 0);
        x = y;
        X = Y;
      }
    }
    return result.filter(piece => piece.length > 1);
  }

  function series(n, fn) {
    return Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  }

  // Columns are the images of the two counterclockwise cores in the
  // stationary left/right basis. T = I + B with B² = 0, U swaps rows.
  function matrix(word) {
    const { k, j } = frame(word);
    const rows = [[1 - j, j], [0 - j, 1 + j]];
    return k % 2 ? rows.reverse() : rows;
  }

  // A half turn around a removed disk counts once in its core coordinate.
  // Passages through the OTHER disk may be closed by its diameter for
  // this calculation. A passage through this disk already joins antipodes.
  function homology(pieces, kind) {
    const path = pieces.slice();
    if (kind === "arc") {
      const p = path[0][0], q = path.at(-1).at(-1);
      const turn = (atan2(p.y, p.x) - atan2(q.y, q.x) + TAU) % TAU;
      path.push(series(32, t => rotate(q, turn * t)));
    }
    return centers.map(c => {
      const turn = (a, b) => atan2((a.x - c) * b.y - a.y * (b.x - c),
        (a.x - c) * (b.x - c) + a.y * b.y);
      let angle = 0;
      for (const [i, line] of path.entries()) {
        for (let j = 1; j < line.length; j++) angle += turn(line[j - 1], line[j]);
        const a = line.at(-1), b = path[(i + 1) % path.length][0];
        if (a.x * c < 0 || distance(a, b) < 1e-5) angle += turn(a, b);
      }
      return Math.round(angle / PI) || 0;
    });
  }
  const presets = {
    arc: [
      { name: "Between crosscaps", pieces: [series(400, t => {
        const x = 2 * t - 1;
        return point(x, -0.48 * sin(PI * x));
      })] },
      { name: "Through one crosscap", pieces: [1, -1].map(s =>
        [point(-d, s * sqrt(1 - d * d)), point(-d, s * r)]).map((p, i) => i ? p.reverse() : p) },
      { name: "Through both crosscaps", pieces: [
        [point(-1, 0), rim(-d, PI)], [rim(-d, 0), rim(d, PI)], [rim(d, 0), point(1, 0)]] },
      { name: "Vertical divider", pieces: [[point(0, -1), point(0, 1)]] }
    ],
    curve: [
      { name: "Around one crosscap", pieces: [series(320, t => point(-d + 0.276 * cos(TAU * t), 0.36 * sin(TAU * t)))] },
      { name: "One-sided loop", pieces: [series(320, t => point(-d - 0.31 * sin(PI * t) ** 2,
        r * cos(PI * t) + 0.175 * sin(TAU * t)))] },
      { name: "Two-sided loop α", pieces: [
        series(512, t => point(-d * cos(PI * t), r + d * sin(PI * t))),
        series(512, t => point(d * cos(PI * t), -r - d * sin(PI * t)))] }
    ]
  };
  const Surface = { d, r, w, rigid, centers, PI, TAU, radius, point, rotate, distance, rim, antipode,
    valid, band, chart, expand, frame, prepare, transform, subdivide, trace, series, presets, matrix, homology };
  if (typeof module !== "undefined") module.exports = Surface;
  else globalThis.Surface = Surface;
})();
