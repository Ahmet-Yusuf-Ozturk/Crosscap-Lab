// The planar source disk maps to a sheet with smooth collars and arched
// handles. An identified pair of rim points maps to ONE point at the crown.
(function () {
  "use strict";
  const { PI, cos, sin, atan2, sqrt, hypot, abs, min, max, ceil } = Math;
  const turn = 2 * PI;
  const xyz = (x, y, z = 0) => ({x, y, z});
  const dist = (p, q) => hypot(p.x - q.x, p.y - q.y);
  const length = (p, q) => hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  const sample = (n, fn) => Array.from({length: n + 1}, (_, i) => fn(i / n));
  const smooth = t => t * t * (3 - 2 * t);
  const up = xyz(0, 0, 1);

  // Incremental planar Delaunay triangulation. Every circular rim bounds
  // an empty disk, so its adjacent sample edges occur in the triangulation.
  // Drop triangles inside the mouths, retaining shared vertices for welding.
  function triangulate(points, tags, indices) {
    const n = points.length, size = n + 3;
    const p = points.concat([xyz(-12, -8), xyz(12, -8), xyz(0, 12)]);
    const order = points.map((_, i) => i).sort((i, j) => p[i].x - p[j].x);
    function triangle(i, j, k) {
      const a = p[i], b = p[j], c = p[k];
      const x = b.x - a.x, y = b.y - a.y, u = c.x - a.x, v = c.y - a.y;
      const det = 2 * (x * v - u * y);
      if (abs(det) < 1e-15) return null;
      const r = x * x + y * y, s = u * u + v * v;
      const dx = (r * v - s * y) / det, dy = (s * x - r * u) / det;
      const radius2 = dx * dx + dy * dy;
      return {i, j, k, x: a.x + dx, y: a.y + dy, radius2,
        right: a.x + dx + sqrt(radius2), positive: det > 0};
    }
    function finish({i, j, k, positive}) {
      if (max(i, j, k) >= n || (tags[i] && tags[i] === tags[j] && tags[j] === tags[k])) return;
      if (positive) indices.push(i, j, k);
      else indices.push(j, i, k);
    }
    let active = [triangle(n, n + 1, n + 2)];
    const edges = new Map();
    function edge(a, b) {
      const key = min(a, b) * size + max(a, b);
      if (!edges.delete(key)) edges.set(key, [a, b]);
    }
    for (const k of order) {
      const q = p[k], keep = [];
      edges.clear();
      for (const tri of active) {
        if (tri.right < q.x - 1e-10) finish(tri);
        else if ((tri.x - q.x) ** 2 + (tri.y - q.y) ** 2 <= tri.radius2 + 1e-13) {
          edge(tri.i, tri.j);
          edge(tri.j, tri.k);
          edge(tri.k, tri.i);
        } else keep.push(tri);
      }
      for (const [i, j] of edges.values()) {
        const t = triangle(i, j, k);
        if (t) keep.push(t);
      }
      active = keep;
    }
    active.forEach(finish);
  }

  // The cross section is swept in a parallel frame. At the far end its
  // horizontal axis reverses, so a roll of π+2θ realizes z ↔ conjugate(z)
  // in the original Cartesian coordinates, even for a tilted pair.
  function handle(a, b, gap) {
    const span = dist(a, b) / 2, ux = (b.x - a.x) / (2 * span), uy = (b.y - a.y) / (2 * span);
    const theta = atan2(uy, ux);
    // Pick the representative in [-π/2, 3π/2). Horizontal handles use
    // the over-the-crown half turn, vertical handles need no roll at all.
    const roll = PI + 2 * theta - turn * Math.round((theta + PI / 4) / PI);
    const width = min(0.33 * gap, 0.105, 0.85 * a.r);
    const foot = a.r + width;
    const radius = min(0.96 * a.r, 0.52 * span);
    const bend = foot - radius;
    // Keep both principal radii of curvature of the ellipse larger than
    // the tube radius, preventing a cusp on the underside of a short arch.
    const height = max(sqrt(1.35 * radius * span),
      min(0.48, 0.8 * span * span / radius, max(0.22, 1.04 * span)));
    const collar = PI * bend / 2, halfArc = PI * (span + height) / 4;
    const mid = xyz((a.x + b.x) / 2, (a.y + b.y) / 2);
    const h = {id: a.id, mate: b.id, radius, span, foot, bend, rise: 0,
      center: xyz(mid.x, mid.y, bend + height)};

    // A section stores its center, radius, radial axis (ex,ez) in the
    // vertical arch plane and the outward normal components in that frame.
    function section(second, s) {
      const base = second ? b : a, sign = second ? -1 : 1;
      if (s <= collar) {
        const t = s / bend;
        return {x: base.x, y: base.y, z: bend * (1 - cos(t)), r: foot - bend * sin(t),
          ex: sign, ez: 0, radial: sin(t), nz: cos(t), roll: second ? roll : 0};
      }
      if (s <= collar + h.rise) {
        return {x: base.x, y: base.y, z: bend + s - collar, r: radius,
          ex: sign, ez: 0, radial: 1, nz: 0, roll: second ? roll : 0};
      }
      const t = min(1, (s - collar - h.rise) / halfArc);
      const phi = (second ? 2 - t : t) * PI / 2;
      const dx = span * sin(phi), dz = height * cos(phi), speed = hypot(dx, dz);
      return {x: mid.x - span * ux * cos(phi), y: mid.y - span * uy * cos(phi),
        z: bend + h.rise + height * sin(phi), r: radius,
        ex: dz / speed, ez: -dx / speed, radial: 1, nz: 0, roll: roll * smooth(phi / PI)};
    }
    function at(ring, angle, normal = false) {
      const x = ring.ex * cos(angle), y = sin(angle), z = ring.ez * cos(angle);
      const u = ux * x - uy * y, v = uy * x + ux * y;
      return normal ? xyz(ring.radial * u, ring.radial * v, ring.nz + z)
        : xyz(ring.x + ring.r * u, ring.y + ring.r * v, ring.z + ring.r * z);
    }
    function mapped(p, second, rho, normal) {
      const f = second ? b : a;
      const t = min(1, max(0, (foot - rho) / width));
      // Match unit radial speed at the foot and the same speed from
      // either side of the glued circle at the crown.
      const s = width * t + (collar + h.rise + halfArc - width) * t * t * (2 - t);
      const ring = section(second, s);
      const beta = atan2(p.y - f.y, p.x - f.x);
      return at(ring, (second ? -beta : beta) - theta + ring.roll, normal);
    }
    function rings(count) {
      const side = second => {
        const result = sample(max(3, ceil(count / 3)), t => section(second, collar * t));
        const extra = ceil(h.rise / 0.045);
        for (let i = 1; i <= extra; i++) result.push(section(second, collar + h.rise * i / extra));
        for (let i = 1; i <= count; i++) result.push(section(second, collar + h.rise + halfArc * i / count));
        return result;
      };
      return side(false).concat(side(true).slice(0, -1).reverse());
    }
    return Object.assign(h, {a, b, mapped, rings, at});
  }

  // Conservative bounding balls cover the swept axes. Lift a crossing
  // arch above the others when both of its vertical legs remain clear.
  function separate(handles, warnings) {
    const used = [];
    for (const h of handles.slice().sort((a, b) => a.span - b.span)) {
      let clear = false;
      const balls = () => {
        const rings = h.rings(20);
        return rings.map((p, i) => ({x: p.x, y: p.y, z: p.z,
          r: p.r + 0.55 * max(length(p, rings[i - 1] || p), length(p, rings[i + 1] || p))}));
      };
      for (let k = 0; k <= 12; k++) {
        h.rise = k * 0.055;
        if (!balls().some(p => used.some(q => length(p, q) <= p.r + q.r))) {
          clear = true;
          break;
        }
      }
      if (!clear) {
        h.rise = 0;
        if (!warnings.length) warnings.push("Some handles may intersect in 3D. Move their rims apart in the disk.");
      }
      h.center.z += h.rise;
      used.push(...balls());
    }
  }

  // Intersect a square grid with the planar sheet, ending exactly at
  // each boundary and each foot. Tube grid lines continue separately.
  function planarGrid(holes) {
    const lines = [];
    for (const swap of [false, true]) for (let i = -11; i <= 11; i++) {
      const y = i / 12, edge = sqrt(1 - y * y);
      const pos = x => swap ? xyz(y, x) : xyz(x, y);
      const cuts = [];
      for (const f of holes) {
        const dx2 = f.r ** 2 - ((swap ? f.x : f.y) - y) ** 2;
        if (dx2 <= 0) continue;
        const x = swap ? f.y : f.x;
        cuts.push([x - sqrt(dx2), x + sqrt(dx2)]);
      }
      let x = -edge;
      for (const [left, right] of cuts.sort((a, b) => a[0] - b[0])) {
        lines.push([pos(x), pos(left)]);
        x = right;
      }
      lines.push([pos(x), pos(edge)]);
    }
    return lines;
  }

  // Sweep an arc in the radius-height plane from an existing ring to a
  // pole. Reuse all ring indices (including the first ring of the cap).
  // Halving the angular sample count near a pole avoids a dense fan of
  // thin faces. The top and bottom use opposite triangle orientations.
  function dome(first, profile, top, vertex, indices, grid) {
    const face = top ? (a, b, c) => indices.push(a, c, b) : (a, b, c) => indices.push(a, b, c);
    const on = ({r, z}, a) => xyz(r * cos(a), r * sin(a), z);
    let prev = first;
    // Section zero is already present as the shared first ring.
    for (let i = 1; i < profile.length; i++) {
      const section = profile[i];
      if (i === profile.length - 1) {
        const pole = vertex(xyz(0, 0, section.z), xyz(0, 0, top ? 1 : -1));
        for (let j = 0; j < prev.length; j++) face(prev[j], pole, prev[(j + 1) % prev.length]);
        break;
      }
      const step = prev.length > 24 && section.r < 0.003 * prev.length ? 2 : 1;
      const count = prev.length / step;
      const next = Array.from({length: count}, (_, j) => {
        const a = turn * j / count;
        return vertex(on(section, a), xyz(section.nr * cos(a), section.nr * sin(a), section.nz));
      });
      for (let j = 0; j < count; j++) {
        const k = (j + 1) % count, a = prev[j * step], b = prev[k * step];
        const middle = step === 2 ? prev[j * step + 1] : b;
        face(a, next[j], middle);
        face(middle, next[j], next[k]);
        if (step === 2) face(middle, next[k], b);
      }
      prev = next;
      if (i % 3 === 2) grid.push(sample(144, t => on(section, turn * t)));
    }
    for (let j = 0; j < 32; j++) grid.push(profile.map(section => on(section, turn * j / 32)));
  }

  // An ellipse in a meridian plane, from its equator towards either pole.
  // Its normal comes from the gradient of the implicit ellipse equation.
  function polarProfile(radius, height, center, count) {
    return sample(count, t => {
      const a = t * PI / 2, x = cos(a), y = sin(a);
      const u = x / radius, v = y / height, len = hypot(u, v);
      return {r: radius * x, z: center + height * y, nr: u / len, nz: v / len};
    });
  }

  function build(input, {closed = false} = {}) {
    if (!Array.isArray(input)) throw new TypeError("Provide a list of features.");
    const features = input.map(f => ({...f}));
    const handles = [], warnings = [], holes = [], boundaries = [];
    const points = [], tags = [], positions = [], normals = [], indices = [];
    function vertex(p, n = up, tag = null) {
      positions.push(p.x, p.y, p.z);
      normals.push(n.x, n.y, n.z);
      tags.push(tag);
      return points.push(p) - 1;
    }
    function gap(f) {
      let g = 1 - hypot(f.x, f.y) - f.r;
      for (const other of features) if (other !== f) g = min(g, dist(f, other) - f.r - other.r);
      return g;
    }
    for (const [i, f] of features.entries()) {
      if (!["handle", "puncture", "boundary"].includes(f.type))
        throw new RangeError("3D supports orientable surfaces only. Remove crosscaps first.");
      if (![f.x, f.y, f.r].every(Number.isFinite) || (f.type === "puncture" ? f.r !== 0 : f.r <= 0) ||
          !(gap(f) > 0)) throw new RangeError("Place distinct features inside the disk.");
      if (f.type === "handle") {
        const j = features.findIndex(g => g.id === f.mate), g = features[j];
        if (i === j || g?.type !== "handle" || g.mate !== f.id || f.r !== g.r)
          throw new RangeError("A handle requires two equal, paired rims.");
        if (i < j) handles.push(handle(f, g, min(gap(f), gap(g))));
      }
    }
    separate(handles, warnings);
    if (closed && !handles.length) {
      // With every genuine boundary filled, the planar chart can cover
      // the northern hemisphere. Its outer rim is the shared equator.
      const equator = Array.from({length: 160}, (_, i) => {
        const a = turn * i / 160, p = xyz(cos(a), sin(a));
        return vertex(p, p);
      });
      const grid = [sample(160, t => xyz(cos(turn * t), sin(turn * t)))];
      for (const sign of [1, -1]) {
        dome(equator, polarProfile(1, sign, 0, 24), sign > 0, vertex, indices, grid);
      }
      function lift(p) {
        const r = hypot(p.x, p.y);
        if (!r) return xyz(0, 0, 1);
        const a = min(r, 1) * PI / 2, scale = sin(a) / r;
        return xyz(p.x * scale, p.y * scale, cos(a));
      }
      const path = pathLifter(lift, lift, null);
      return {positions, normals, indices, lift, normal: lift, path, boundaries, handles, grid, warnings, closed};
    }
    function boundary(f, count) {
      const line = sample(count, t => xyz(f.x + f.r * cos(turn * t), f.y + f.r * sin(turn * t)));
      line[count] = line[0];
      if (!closed) boundaries.push(line);
      return Array.from({length: count}, (_, i) => vertex(line[i], up, f));
    }
    const outer = boundary({x: 0, y: 0, r: 1}, 224);
    for (const f of features) if (f.type === "boundary" && !closed) {
      holes.push(f);
      boundary(f, max(36, ceil(234 * f.r)));
    }
    const detail = min(1, sqrt(2 / max(1, handles.length)));
    for (const h of handles) {
      h.count = max(14, 2 * ceil(28 * detail), 2 * ceil(116 * h.foot));
      const ends = h.rings(1);
      h.ends = [h.a, h.b].map((f, i) => {
        const tag = {x: f.x, y: f.y, r: h.foot, h, second: !!i};
        holes.push(tag);
        return Array.from({length: h.count}, (_, k) =>
          vertex(h.at(i ? ends.at(-1) : ends[0], turn * k / h.count), up, tag));
      });
    }
    // Staggered interior samples prevent long skinny triangles in the disk.
    const step = 0.045;
    for (let j = -25; j <= 25; j++) for (let i = -22; i <= 22; i++) {
      const p = xyz(step * (i + (j % 2) / 2), step * j * sqrt(3) / 2);
      if (hypot(p.x, p.y) < 1 - 0.6 * step && holes.every(f => dist(p, f) > f.r + 0.6 * step)) vertex(p);
    }
    triangulate(points, tags, indices);
    const grid = planarGrid(holes);
    if (closed) {
      // The entire old disk stays fixed. A quarter circle gives a
      // horizontal tangent at the old outer rim and a vertical tangent
      // where the collar meets the lower ellipsoid.
      const bend = 0.10;
      const profile = sample(10, t => {
        const a = t * PI / 2;
        return {r: 1 + bend * sin(a), z: bend * (cos(a) - 1), nr: sin(a), nz: cos(a)};
      });
      profile.push(...polarProfile(1 + bend, -0.48, -bend, 21).slice(1));
      dome(outer, profile, false, vertex, indices, grid);
    }
    for (const h of handles) {
      const rings = h.rings(max(7, ceil(27 * detail)));
      let prev = h.ends[0];
      for (let i = 1; i < rings.length; i++) {
        const ring = rings[i];
        const next = i === rings.length - 1 ? h.ends[1] :
          Array.from({length: h.count}, (_, j) => {
            const a = turn * j / h.count;
            return vertex(h.at(ring, a), h.at(ring, a, true));
          });
        for (let j = 0; j < h.count; j++) {
          const k = (j + 1) % h.count;
          indices.push(prev[j], prev[k], next[j], prev[k], next[k], next[j]);
        }
        prev = next;
      }
      const gridRings = h.rings(32);
      for (let i = 0; i < 12; i++) grid.push(gridRings.map(ring => h.at(ring, turn * i / 12)));
      for (let i = 4; i < gridRings.length - 1; i += 5) {
        grid.push(sample(72, t => h.at(gridRings[i], turn * t)));
      }
    }

    const feet = holes.filter(f => f.h);
    function map(p, normal) {
      for (const foot of feet) {
        const d = dist(p, foot);
        if (d < foot.r) return foot.h.mapped(p, foot.second, d, normal);
      }
      return normal ? xyz(0, 0, 1) : xyz(p.x, p.y);
    }
    const lift = p => map(p, false), normal = p => map(p, true);
    const path = pathLifter(lift, normal, feet);
    const info = handles.map(({id, mate, center, radius}) => ({id, mate, center, radius}));
    return {positions, normals, indices, lift, normal, path, boundaries, handles: info, grid, warnings, closed};
  }

  function pathLifter(lift, normal, feet) {
    return function path(line, offset = 0) {
      if (!line.length) return [];
      function project(p) {
        const q = lift(p);
        if (!offset) return q;
        const n = normal(p);
        return xyz(q.x + n.x * offset, q.y + n.y * offset, q.z + n.z * offset);
      }
      const result = [project(line[0])];
      function segment(a, b, A, B, depth) {
        const mid = xyz((a.x + b.x) / 2, (a.y + b.y) / 2), m = project(mid);
        const chord = xyz((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
        if (depth < 16 && (length(m, chord) > 0.00025 || length(A, B) > 0.025)) {
          segment(a, mid, A, m, depth + 1);
          segment(mid, b, m, B, depth + 1);
        } else result.push(B);
      }
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y;
        const l2 = dx * dx + dy * dy;
        // Test the whole source segment. Both endpoints and even its
        // midpoint can miss a narrow collar near one end of a long line.
        const near = !feet || feet.some(f => {
          const t = l2 ? max(0, min(1, ((f.x - a.x) * dx + (f.y - a.y) * dy) / l2)) : 0;
          return (a.x + t * dx - f.x) ** 2 + (a.y + t * dy - f.y) ** 2 < f.r ** 2;
        });
        const end = project(b);
        if (near) segment(a, b, result.at(-1), end, 0);
        else result.push(end);
      }
      return result;
    };
  }
  if (typeof module !== "undefined") module.exports = {build};
  else globalThis.Geometry3D = {build};
})();
