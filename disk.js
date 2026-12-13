// The disk model and the API shared by the editor and the portable SDK.
(function () {
  "use strict";
  const load = (file, name) => typeof module === "undefined" ? globalThis[name] : require("./" + file + ".js");
  const S = load("engine", "Surface"), Pen = load("draw", "Pen"), H = load("homology", "Homology");
  const Paths = load("paths", "Paths"), Shear = load("physics", "Shear");
  const { point, distance, radius, d, r, PI, TAU, rotate, series } = S;
  const { abs, min, max, sqrt, hypot, cos, sin } = Math;
  const types = { crosscap: ["c", 0.11], puncture: ["p", 0], boundary: ["b", 0.09], handle: ["h", 0.09] };
  const limits = Object.freeze({ features: 100, moves: 12, bytes: 2000000 });
  function base() {
    return S.centers.map((x, i) => ({ id: "c" + (i + 1), type: "crosscap", x, y: 0, r }));
  }
  function example() {
    const items = [
      ["crosscap",-.49,0,.126], ["crosscap",0,.29,.124], ["crosscap",.49,-.04,.126],
      ["boundary",-.19,-.36,.104], ["puncture",.24,-.42,0], ["puncture",.48,.47,0]
    ];
    const features = items.reduce((list, item) => add(list, ...item), []);
    const moves = [{ op: "Y", pair: ["c1","c3"] }, { op: "H", pair: ["p1","p2"] }];
    const path = { kind: "arc", name: "Across the mixed disk", pieces: [
      [point(-1,0), point(-.616,0)],
      [point(-.364,0), point(0,-.08), point(.3,-.22), point(.64,-.2), point(sqrt(.96),-.2)]
    ] };
    return { version: 1, features, moves, path, time: 0 };
  }
  function add(features, type, x, y, size) {
    if (typeof type !== "string" || !Object.hasOwn(types, type)) throw new RangeError("Unknown feature type");
    if (type === "handle") return addHandle(features, x, y, size);
    const [prefix, defaultSize] = types[type];
    let n = 1;
    while (features.some(f => f.id === prefix + n)) n++;
    const next = [...features, { id: prefix + n, type, x, y, r: size ?? defaultSize }];
    check(next);
    return next;
  }
  function addHandle(features, x, y, size = 0.09, spacing = 4 * size) {
    if (!Number.isFinite(spacing) || spacing <= 0) throw new RangeError("Choose a positive rim spacing.");
    let n = 1;
    while (features.some(f => f.id === "h" + n || f.id === "h" + (n + 1))) n += 2;
    const a = "h" + n, b = "h" + (n + 1);
    return check([...features,
      { type: "handle", id: a, mate: b, x: x - spacing / 2, y, r: size },
      { type: "handle", id: b, mate: a, x: x + spacing / 2, y, r: size }
    ]);
  }
  function check(features) {
    if (!Array.isArray(features)) throw new TypeError("Provide a list of features.");
    const ids = new Set();
    for (const f of features) {
      if (typeof f?.type !== "string" || !Object.hasOwn(types, f.type) ||
          typeof f.id !== "string" || !/^[cbph][1-9][0-9]{0,5}$/.test(f.id) ||
          f.id[0] !== types[f.type][0] || ids.has(f.id)) throw new TypeError("Use a unique feature ID such as c1, b1 or p1.");
      ids.add(f.id);
      if (f.type === "handle") {
        const mate = features.find(g => g?.id === f.mate);
        if (mate === f || mate?.type !== "handle" || mate.mate !== f.id || mate.r !== f.r)
          throw new RangeError("A handle needs two distinct equal rims referencing each other.");
      }
      if (![f.x, f.y, f.r].every(Number.isFinite) ||
          (f.type === "puncture" ? f.r !== 0 : f.r < 0.035)) throw new RangeError("Check the position and radius of " + f.id + ".");
      if (1 - radius(f) - f.r < 0.035 - 1e-10) throw new RangeError("Leave a little space inside the outer boundary.");
      for (const other of features) {
        if (other && f !== other && distance(f, other) - f.r - other.r < 0.045 - 1e-10)
          throw new RangeError("Leave a gap between " + f.id + " and " + other.id + ".");
      }
    }
    return features;
  }

  function gap(f, features) {
    let space = 1 - radius(f) - f.r;
    for (const other of features) if (other !== f) space = min(space, distance(f, other) - f.r - other.r);
    return space;
  }
  function linear(x, a, b, A, B) {
    return A + (x - a) * (B - A) / (b - a);
  }
  function mapAxis(x, input, output) {
    let i = 1;
    while (i < input.length - 1 && x > input[i]) i++;
    return linear(x, input[i - 1], input[i], output[i - 1], output[i]);
  }

  // Conjugate the reference disk into a neighborhood of a connecting arc.
  // Both axes have explicit monotone inverses. The embedding is an exact
  // similarity on each selected cap, so its rim map descends to the quotient.
  function chart(features, pair, op = "B") {
    check(features);
    if (op==="R" || op==="R-") {
      if(!Array.isArray(pair) || pair.length!==1 ||
        (pair[0]!=="outer" && !features.some(f=>f.type==="boundary" && f.id===pair[0])))
        throw new RangeError("Select one genuine boundary for the collar twist.");
      return meridian(features,pair);
    }
    if (!Array.isArray(pair) || pair.length !== 2 || pair[0] === pair[1])
      throw new RangeError("Choose two distinct features.");
    const selected = features.filter(f => pair.includes(f.id));
    const handle = selected.length === 2 && selected[0].type === "handle" && selected[0].mate === selected[1].id;
    const planar = selected.every(f => f.type === "boundary" || f.type === "puncture");
    if (selected.length !== 2 || (!planar && !handle && selected.some(f => f.type !== "crosscap"))) {
      throw new RangeError("Choose two crosscaps, the rims of one handle, or two punctures or inner boundaries.");
    }
    if (handle && (op === "A" || op === "A-")) return meridian(features, pair);
    if (handle) pair = selected.map(f => f.id);
    // A puncture only needs a coordinate neighborhood around its center.
    // Actual boundary circles retain their radii and full parametrizations.
    if (planar) features = features.map(f => f.type === "puncture" && pair.includes(f.id) ?
      { ...f, r: min(0.11, gap(f, features) * 0.25) } : f);
    const [A, B] = pair.map(id => features.find(f => f.id === id));
    const L = distance(A, B), ex = (B.x - A.x) / L, ey = (B.y - A.y) / L;
    const plane = (x, y) => point(A.x + ex * x - ey * y, A.y + ey * x + ex * y);
    const axis = p => point((p.x - A.x) * ex + (p.y - A.y) * ey, (p.y - A.y) * ex - (p.x - A.x) * ey);
    if (!planar && !handle && features.length === 2 && A.y === 0 && B.y === 0 && abs(A.x) === d && B.x === -A.x && A.r === r && B.r === r) {
      const orient = ex > 0 ? p => p : p => point(-p.x, -p.y);
      return { pair, standard: true, toWorld: orient, toLocal: orient, detours: 0 };
    }
    const others = features.filter(f => f !== A && f !== B);
    const obstacles = others.map(f => {
      const p = axis(f), extra = min(0.21, 0.45 * gap(f, features));
      // Shift the circle slightly away from the axis to bound its slope at
      // the two junctions. The entire bend lies in an empty buffer around f.
      const sign = abs(p.y) < 1e-10 ? (A.id < B.id ? 1 : -1) : Math.sign(p.y);
      return { x: p.x, y: p.y + sign * extra * 0.16, size: f.r + extra * 0.84, sign };
    }).filter(o => o.x > 0 && o.x < L && abs(o.y) < o.size);

    const aGap = gap(A, features), bGap = gap(B, features);
    const margin = (f, clearance) => f.r + min(max(0.08, 0.86 * L - f.r), clearance * 0.86);
    const localAxis = [-1, -d - r, -d + r, d - r, d + r, 1];
    const worldAxis = [-margin(A, aGap), -A.r, A.r, L - B.r, L + B.r, L + margin(B, bGap)];
    const normal = min(1, L / (2 * d));
    const boundA = A.r + min(0.068, aGap * 0.42), boundB = B.r + min(0.068, bGap * 0.42);
    const half = (rad, x) => sqrt(max(0, rad * rad - x * x));
    function column(x, X) {
      if (abs(x) >= 1) return { offset: 0, u: 0, v: 0, k: normal, edge: 0, width: 0 };
      let offset = 0;
      for (const o of obstacles) {
        const h = half(o.size, X - o.x);
        if (h > abs(o.y)) { offset = o.y - o.sign * h; break; }
      }
      const m = plane(X, offset);
      let clearance = 1 - radius(m);
      for (const f of others) clearance = min(clearance, distance(f, m) - f.r);
      const edge = half(1, x);
      const feature = x < 0 ? A : B;
      const u = feature.type === "puncture" ? 0 : half(r, abs(x) - d), v = u * feature.r / r;
      // Either the clearance ball or the selected cap's enlarged disk
      // provides a safe full vertical segment, including in a narrow gap.
      const width = max(min(normal * edge, 0.9 * clearance), half(boundA, X), half(boundB, X - L));
      return { offset, u, v, k: (width - v) / (edge - u), edge, width };
    }
    function toWorld(p) {
      const X = mapAxis(p.x, localAxis, worldAxis);
      const { offset, u, v, k, edge, width } = column(p.x, X);
      const Y = abs(p.y) >= edge ? Math.sign(p.y) * (width + (abs(p.y) - edge) * normal)
        : abs(p.y) < u ? p.y * v / u : Math.sign(p.y) * (v + (abs(p.y) - u) * k);
      return plane(X, Y + offset);
    }
    function toLocal(p) {
      const { x: X, y: Y } = axis(p);
      const x = mapAxis(X, worldAxis, localAxis);
      const { offset, u, v, k, edge, width } = column(x, X);
      const y = Y - offset;
      return point(x, abs(y) >= width ? Math.sign(y) * (edge + (abs(y) - width) / normal)
        : abs(y) < v ? y * u / v : Math.sign(y) * (u + (abs(y) - v) / k));
    }
    // Outer collar twists can compress nearby strands very tightly when
    // wrapping them around an intervening obstacle. Refine these more.
    const patch = { pair, standard: false, rotation: Math.atan2(ey, ex), toWorld, toLocal,
      cutRadius: planar ? S.rigid : undefined, braid: planar && selected.every(f=>f.type==="puncture"),
      tolerance: planar ? 0.0000004 : 0.000004, detours: obstacles.length };
    return handle ? longitude(patch, features) : patch;
  }

  const smooth = u => u * u * (3 - 2 * u);
  // Give the chosen rim a collar smaller than its distance to any other
  // feature. Its inner edge is a genuine meridian, parallel to the rim.
  function meridian(features, pair) {
    const a = features.find(f => f.id === pair[0]);
    // The outer twist has an empty collar enclosing every mark. A full
    // turn on the inside lip has the same sign as a positive pair twist.
    const outside=pair[0]==="outer";
    const center=outside ? {x:0,y:0} : a;
    const width = outside ? min(.32,.88*(1-max(0,...features.map(f=>radius(f)+f.r)))) :
      min(1.8 * a.r, 0.9 * gap(a, features));
    const inner = outside ? 1-width : a.r + 0.2 * width, outer = outside ? 1 : a.r + width;
    const local = [0, S.rigid, 1], world = [0, inner, outer];
    function toLocal(p) {
      const dx = p.x - center.x, dy = p.y - center.y, h = hypot(dx, dy);
      const scale = h ? mapAxis(h, world, local) / h : 0;
      return point(scale * dx, scale * dy);
    }
    function toWorld(p) {
      const h = radius(p), scale = h ? mapAxis(h, local, world) / h : 0;
      return point(center.x + scale * p.x, center.y + scale * p.y);
    }
    const ring = h => series(160, t => point(center.x + h * cos(TAU * t), center.y + h * sin(TAU * t)));
    return { pair, standard: false, toLocal, toWorld, detours: 0, cutRadius: S.rigid,
      tolerance: 0.0000005, guide: [ring(inner)], support: [ring(outer)] };
  }

  // In strip coordinates the facing sides of the two holes are paired
  // horizontally. In world coordinates the prescribed pairing is complex
  // conjugation of the offsets. Correct the chart rotation θ on rim two
  // by π−2θ, tapered to zero before reaching rim one.
  const bandWidth = 0.1;
  const halfSpan = y => d - sqrt(max(0, r * r - y * y));
  const strip = (u, y) => point((2 * u - 1) * halfSpan(y), y);
  function longitude(base, features) {
    const correction = PI - 2 * base.rotation;
    // Keep the same lift for small tilts on either side of horizontal.
    const twist = correction < -PI / 2 ? correction + TAU : correction > 1.5 * PI ? correction - TAU : correction;
    function adjust(p, sign) {
      const v = point(p.x - d, p.y);
      const t = (radius(v) - r) / 0.16;
      if (t >= 1) return p;
      const q = rotate(v, sign * twist * (1 - smooth(max(0, t))));
      return point(q.x + d, q.y);
    }
    const toWorld = p => base.toWorld(adjust(p, 1));
    const toLocal = p => adjust(base.toLocal(p), -1);
    const edge = (y, n = 512) => series(n, t => toWorld(strip(t, y)));
    const rim = u => series(48, t => toWorld(strip(u, (2 * t - 1) * bandWidth)));
    const outline = [...edge(-bandWidth), ...rim(1), ...edge(bandWidth).reverse(), ...rim(0).reverse()];
    // On a sharply bent chart even a short chord can clip the mate rim.
    // The same longitude is used as a path preset and as an H₁ basis vector.
    let guide = [edge(0)];
    for (let n = 1024; Pen.validate("curve", guide, features); n *= 2) {
      if (n > 8192) throw new RangeError("The longitude is too narrow to resolve. Spread the handle rims apart.");
      guide = [edge(0, n)];
    }
    return { ...base, toWorld, toLocal, longitudinal: true, guide, support: [outline] };
  }

  // Test for intersections including tangencies. A pathological vertical
  // bundle can exhaust the sweep budget, in which case keep the original.
  function simple(lines) {
    const side = (a,b,p) => (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
    const edges = [];
    for (const l of lines) for (let i=1;i<l.length;i++) {
      // Projecting a closed curve can create two distinct point objects
      // for its base point. Its first and last edges are still neighbors.
      const a=l[i-1], b=i===l.length-1 && distance(l[i],l[0])<1e-11 ? l[0] : l[i];
      edges.push({a,b,x:min(a.x,b.x),end:max(a.x,b.x),y:min(a.y,b.y),top:max(a.y,b.y)});
    }
    let tests=3000000;
    edges.sort((a,b)=>a.x-b.x);
    const height=edges.length>2000 ? 128 : 0;
    const rows=Array.from({length:2*height+1},()=>[]);
    const row=y=>max(0,min(2*height,Math.floor((y+1)*height)));
    for (const edge of edges) {
      const {a,b,x,y,top}=edge;
      for (let k=row(y);k<=row(top);k++) {
        const active=rows[k];
        let n=0;
        for (const prev of active) {
          if (--tests<0) return false;
          if (prev.end<x) continue;
          active[n++]=prev;
          const {a:c,b:d}=prev;
          if (b===c || a===d || top<prev.y || y>prev.top) continue;
          if (side(a,b,c)*side(a,b,d)<=0 && side(c,d,a)*side(c,d,b)<=0) return false;
        }
        active.length=n;
        active.push(edge);
      }
    }
    return true;
  }

  // Before re-sampling in a different chart, discard redundant samples
  // only along monotone subarcs in a very thin, obstacle-free strip.
  // Orthogonal projection onto the chord is a homotopy in that strip.
  // Preserve every piece endpoint and reject intersecting output.
  function compact(features,lines) {
    if (lines.reduce((n,l)=>n+l.length,0)<12000) return lines;
    const eps=0.000012;
    function safe(line,i,j) {
      const a=line[i], b=line[j], x=b.x-a.x, y=b.y-a.y, sq=x*x+y*y;
      if (!sq || sq>0.012**2) return false;
      let prior=0;
      for (let k=i+1;k<j;k++) {
        const u=line[k].x-a.x, v=line[k].y-a.y, t=x*u+y*v;
        if (t<=prior || t>=sq || (x*v-y*u)**2>eps*eps*sq) return false;
        prior=t;
      }
      for (const f of features) {
        const u=f.x-a.x, v=f.y-a.y, t=min(1,max(0,(u*x+v*y)/sq));
        if ((u-t*x)**2+(v-t*y)**2<=(f.r+eps)**2) return false;
      }
      return true;
    }
    const candidate=lines.map(line=>{
      const out=[line[0]];
      function reduce(i,j) {
        if (j===i+1 || safe(line,i,j)) out.push(line[j]);
        else {
          const k=(i+j)>>1;
          reduce(i,k); reduce(k,j);
        }
      }
      for (let i=0;i+1<line.length;i+=16) reduce(i,min(line.length-1,i+16));
      return out;
    });
    return simple(candidate) ? candidate : lines;
  }

  // Subdivide straight segments in the world disk before tracing in a
  // nonlinear local chart. Refine near a seam, a narrow passage or a bend.
  function prepare(pieces, patch) {
    if (patch.standard) return S.subdivide(pieces.map(line => line.map(patch.toLocal)));
    let total = 0;
    const scale=patch.braid && !patch.detours && pieces.some(l=>l.length>5000 ||
      l.reduce((d,p,i)=>i ? d+distance(p,l[i-1]) : d,0)>200) ? 2 : 1;
    return pieces.map(line => {
      const q = p => {
        // Planar collars and handle strips never use the crosscap band
        // coordinates. Avoid solving for them at every sampled vertex.
        const local = patch.toLocal(p);
        const a = patch.cutRadius || patch.longitudinal ?
          {p:local, collar:smooth(min(1,max(0,(radius(local)-S.rigid)/(1-S.rigid))))} : S.prepare(local);
        a.world = p;
        return a;
      };
      const result = [q(line[0])];
      function edge(a, b, x, y, depth) {
        if (++total > 200000) throw new RangeError("Too many path segments. Simplify the path or shorten the sequence.");
        const span = distance(x.p, y.p);
        if (depth < 16 && (distance(a, b) > 0.004*scale || (span > 0.005*scale && (x.collar < 1 || y.collar < 1)))) {
          const onGuide = patch.longitudinal && span < 0.02 && abs(x.p.y) < 1e-10 && abs(y.p.y) < 1e-10 &&
            max(abs(x.p.x), abs(y.p.x)) <= d - r + 1e-9;
          const m = onGuide ? patch.toWorld(point((x.p.x + y.p.x) / 2, 0)) :
            point((a.x + b.x) / 2, (a.y + b.y) / 2);
          const z = q(m);
          edge(a, m, x, z, depth + 1);
          edge(m, b, z, y, depth + 1);
        } else result.push(y);
      }
      for (let i = 1; i < line.length; i++) edge(line[i - 1], line[i], result.at(-1), q(line[i]), 0);
      return result;
    });
  }

  // A seam in the source can disappear in the image. Coalesce continuous
  // pieces and snap numerical seam hits before entering another pair chart.
  function join(lines, features) {
    const pieces = [];
    for (const line of lines) {
      const prior = pieces.at(-1), p = prior?.at(-1), q = line[0];
      if (prior && distance(p, q) < 1e-5) {
        for (let i = 1; i < line.length; i++) prior.push(line[i]);
        continue;
      }
      if (prior) {
        const h = features.find(f => f.type === "handle" && abs(distance(p, f) - f.r) < 0.00005);
        if (h) {
          const mate = features.find(f => f.id === h.mate);
          const k = h.r / distance(h, p);
          const dx = (p.x - h.x) * k, dy = (p.y - h.y) * k;
          const target = point(mate.x + dx, mate.y - dy);
          if (distance(q, target) > 0.00005) throw new RangeError("The handle seam was too close to resolve.");
          prior[prior.length - 1] = point(h.x + dx, h.y + dy);
          line[0] = target;
          pieces.push(line);
          continue;
        }
        const f = features.find(c => c.type === "crosscap" &&
          hypot(2 * c.x - p.x - q.x, 2 * c.y - p.y - q.y) < 0.00005);
        if (!f) throw new RangeError("A seam is too close to resolve. Simplify the path or spread the features apart.");
        const k = f.r / distance(f, p);
        prior[prior.length - 1] = point(f.x + (p.x - f.x) * k, f.y + (p.y - f.y) * k);
        line[0] = point(2 * f.x - prior.at(-1).x, 2 * f.y - prior.at(-1).y);
      }
      pieces.push(line);
    }
    return pieces;
  }

  // The handle's longitude is a single strip with u=0 glued to u=1.
  // Split a displayed path at a wrap, and also at y=0 during the open
  // cut. Refine in the original surface so every frame is reversible.
  function traceLongitude(patch, prepared, state) {
    const lines = [];
    let line, count = 0;
    function evaluate(world, local) {
      const { x, y } = local;
      if (abs(y) > bandWidth || abs(x) > halfSpan(y) + 1e-8) return { world, p: world };
      const u = min(1, max(0, (x / halfSpan(y) + 1) / 2));
      const side = y < -1e-10 ? 1 : -1;
      const dist = abs(2 * smooth((y + bandWidth) / (2 * bandWidth)) - 1);
      const slip = side * (state.k * (1 - dist) + state.du * Shear.sample(state.progress, dist)) / 2;
      const s = u + slip, v = slip ? s - Math.floor(s) : u;
      return { world, side, v, dist, axis: abs(y) < 1e-10 ? x : null,
        p: slip ? patch.toWorld(strip(v, y)) : world };
    }
    function edge(a, b, depth) {
      if (++count > 240000) throw new RangeError("The handle path is too dense. Shorten the sequence.");
      if (!a.side && !b.side) { line.push(b.p); return; }
      const seam = a.side && b.side && abs(a.v - b.v) > 0.5;
      const cut = state.cut && a.side && b.side && a.side !== b.side;
      const wind = a.side && b.side && abs(a.dist - b.dist) * (abs(state.k) + abs(state.du));
      const X = b.p.x - a.p.x, Y = b.p.y - a.p.y, len = X * X + Y * Y;
      if (depth < 22) {
        // A chord through a bent guide can alternate between the two
        // lips of the cut. Refine the guide in strip coordinates instead.
        const w = a.axis != null && b.axis != null ? patch.toWorld(point((a.axis + b.axis) / 2, 0)) :
          point((a.world.x + b.world.x) / 2, (a.world.y + b.world.y) / 2);
        const mid = evaluate(w, patch.toLocal(w)), dx = mid.p.x - a.p.x, dy = mid.p.y - a.p.y;
        const t = len ? max(0, min(1, (X * dx + Y * dy) / len)) : 0;
        if (cut || seam || wind > 0.1 || len > 0.003 ** 2 ||
            (dx - t * X) ** 2 + (dy - t * Y) ** 2 > 0.000001 ** 2) {
          edge(a, mid, depth + 1);
          edge(mid, b, depth + 1);
          return;
        }
      }
      if (seam || cut || len > 0.025 ** 2) {
        line = [b.p];
        lines.push(line);
      } else line.push(b.p);
    }
    for (const piece of prepared) {
      let a = evaluate(piece[0].world, piece[0].p);
      line = [a.p];
      lines.push(line);
      for (let i = 1; i < piece.length; i++) {
        const b = evaluate(piece[i].world, piece[i].p);
        edge(a, b, 0);
        a = b;
      }
    }
    return lines.filter(l => l.length > 1);
  }
  // Dense braids use only the outer collar. Evaluate its map directly
  // without solving for the unrelated crosscap band at every midpoint.
  // Keep the same local span and winding limits as the reference trace
  // and resolve bends in world coordinates, including inside the collar.
  // Display only. The input already has small edges in both charts.
  // Subdivide large changes of angle and long image chords, omitting
  // the subpixel curvature pass used to feed the next calculation.
  // A preview never becomes a checkpoint, an export or a settled frame.
  function previewBraid(patch, prepared, state) {
    const winding=abs(state.k)+abs(state.du);
    let count=0;
    function project(q) {
      const p=S.transform(q,state);
      return p===q.p ? q.world : patch.toWorld(p);
    }
    return prepared.map(piece=>{
      const out=[project(piece[0])];
      function edge(a,b,end,depth) {
        if(++count>450000 || depth>24) throw new RangeError("The braid is too dense to display.");
        if(abs(a.collar-b.collar)*winding>.025 || distance(out.at(-1),end)>.021) {
          const world=point((a.world.x+b.world.x)/2,(a.world.y+b.world.y)/2);
          const p=patch.toLocal(world);
          const mid={p,world,collar:smooth(min(1,max(0,(radius(p)-S.rigid)/(1-S.rigid))))};
          edge(a,mid,project(mid),depth+1);
          edge(mid,b,end,depth+1);
        } else out.push(end);
      }
      for(let i=1;i<piece.length;i++) edge(piece[i-1],piece[i],project(piece[i]),0);
      return out;
    });
  }
  function traceBraid(patch,prepared,state) {
    let count=0;
    const winding=abs(state.k)+abs(state.du);
    function evaluate(q) {
      const p=S.transform(q,state);
      return {p,source:q,world:p===q.p ? q.world : patch.toWorld(p)};
    }
    return prepared.map(piece=>{
      let a=evaluate(piece[0]);
      const out=[a.world];
      function edge(a,b,depth) {
        if (++count>450000 || depth>24)
          throw new RangeError("The braid is too dense to resolve. Shorten the sequence or simplify the path.");
        const x=a.source, y=b.source;
        if (x.collar===1 && y.collar===1) {out.push(b.world);return;}
        const world=point((x.world.x+y.world.x)/2,(x.world.y+y.world.y)/2);
        const p=patch.toLocal(world);
        const mid=evaluate({world,p,collar:smooth(min(1,max(0,(radius(p)-S.rigid)/(1-S.rigid))))});
        const dx=b.world.x-a.world.x, dy=b.world.y-a.world.y;
        const u=mid.world.x-a.world.x, v=mid.world.y-a.world.y;
        const sq=dx*dx+dy*dy, t=sq ? min(1,max(0,(u*dx+v*dy)/sq)) : 0;
        if (abs(x.collar-y.collar)*winding>.1 || distance(a.p,b.p)>.012 ||
            sq>.009**2 || (u-t*dx)**2+(v-t*dy)**2>.000004**2) {
          edge(a,mid,depth+1);
          edge(mid,b,depth+1);
        } else out.push(b.world);
      }
      for (let i=1;i<piece.length;i++) {
        const b=evaluate(piece[i]);
        edge(a,b,0);
        a=b;
      }
      return out;
    });
  }
  function image(patch, prepared, state, preview=false) {
    if (patch.longitudinal) return traceLongitude(patch, prepared, state);
    if (!patch.standard) {
      // Long puncture words can exhaust the subdivision budget on bends
      // much smaller than a display pixel. Use the reference chart's
      // world tolerance. Local winding and seam tests stay unchanged.
      if(preview && state.progress && patch.braid && !patch.detours &&
          prepared.reduce((n,l)=>n+l.length,0)>1800) return previewBraid(patch,prepared,state);
      const dense = patch.braid && !patch.detours &&
        prepared.reduce((n,l)=>n+l.length,0)>13000;
      return dense ? traceBraid(patch,prepared,state) : S.trace(prepared,state,patch);
    }
    return S.trace(prepared, state).map(line => line.map(patch.toWorld));
  }

  // A planar Dehn twist is two half turns of the outer collar. Leave the
  // inner disk fixed even during playback, opening the collar at its inner
  // edge until the two copies of the cut agree after one complete turn.
  function runState(run, time = Infinity) {
    const { word, starts } = run;
    if (run.patch.longitudinal) {
      const state = S.frame(word, time);
      return { ...state, angle: 0, cut: state.progress > 0 };
    }
    if (word.length === starts.length) return S.frame(word, time);
    const t = min(time, starts.length), i = Math.floor(t);
    const offset = starts[i] ?? word.length;
    const state = S.frame(word, offset + (t - i));
    if ((starts[i + 1] ?? word.length) - offset === 1) return state;
    // An earlier H on the same puncture pair may have swapped its labels.
    // Keep that position throughout D. True boundaries always have even k.
    return { ...state, du: 2 * state.du, angle: S.PI * (state.k % 2 || 0), cut: state.progress > 0 };
  }
  function splitCollar(prepared, patch) {
    const pieces = [];
    for (const source of prepared) {
      let line = [source[0]];
      for (let i = 1; i < source.length; i++) {
        const a = source[i - 1], b = source[i];
        const inside = a.collar === 0;
        if (inside !== (b.collar === 0)) {
          // Bisect in the world disk, where the input edge is straight.
          let inner = inside ? a.world : b.world, outer = inside ? b.world : a.world;
          for (let n = 0; n < 36; n++) {
            const mid = point((inner.x + outer.x) / 2, (inner.y + outer.y) / 2);
            if (radius(patch.toLocal(mid)) <= patch.cutRadius) inner = mid;
            else outer = mid;
          }
          const fixed = { p: patch.toLocal(inner), world: inner, collar: 0 };
          const moving = { p: patch.toLocal(outer), world: outer, collar: Number.EPSILON };
          line.push(inside ? fixed : moving);
          pieces.push(line);
          line = [inside ? moving : fixed];
        }
        line.push(b);
      }
      pieces.push(line);
    }
    return pieces;
  }
  function compile(features, moves, path) {
    features = check(features.map(f => ({ ...f })));
    const error = Pen.validate(path.kind, path.pieces, features);
    if (error) throw new RangeError(error);
    if (!Array.isArray(moves)) throw new TypeError("Provide a list of moves.");
    moves = moves.map(({op, pair}) => ({op, pair: Array.isArray(pair) ? pair.slice() : null}));
    const spacing=features.length && features.every(f=>f.type==="puncture") ? .006 : .003;
    let samples = 0;
    for (const line of path.pieces) {
      samples++;
      for (let i = 1; i < line.length; i++) samples += Math.ceil(distance(line[i - 1], line[i]) / spacing);
    }
    if (samples > 100000) throw new RangeError("Too many path segments. Simplify the input path.");
    const kind = path.kind;
    const coordinates = H.coordinates(features, path.pieces, kind);
    function checkImage(lines, matrix) {
      if (!coordinates) return;
      const measured = H.coordinates(features, lines, kind);
      const expected = matrix.map(row => row.reduce((sum, v, i) => sum + v * coordinates[i], 0));
      if (!measured || measured.some((v, i) => v !== expected[i])) {
        throw new RangeError("The sampled path failed the homology check. Shorten the sequence or spread the features apart.");
      }
    }
    const labels = Object.fromEntries(features.map(f => [f.id, f.id]));
    const runs = [], steps = [], cache = new Map();
    for (const [index, move] of moves.entries()) {
      const { op, pair } = move;
      if (typeof op !== "string" || !/^[UTYHDABR]-?$/.test(op)) throw new RangeError("Unknown generator.");
      const rim=op[0]==="R";
      if (!Array.isArray(pair) || pair.length !== (rim?1:2)) throw new RangeError("Check the move targets.");
      const selected = features.filter(f => pair.includes(f.id));
      const handle = op[0] === "A" || op[0] === "B";
      const full = rim || op[0] === "D" || op[0] === "A", braid = op[0] === "H";
      if (handle && (selected.length !== 2 || selected[0].type !== "handle" || selected[0].mate !== selected[1].id))
        throw new RangeError("Select both rims of one handle.");
      const allowed = handle ? ["handle"] : full ? ["puncture", "boundary"] : [braid ? "puncture" : "crosscap"];
      if (!rim && (selected.length !== 2 || selected.some(f => !allowed.includes(f.type)))) {
        throw new RangeError(full ? "Choose two distinct punctures or inner boundaries." :
          "Choose two distinct " + allowed[0] + "s.");
      }
      const ordered = rim || op[0] === "A" ? pair : selected.map(f => f.id);
      const key = (handle || rim ? op[0] : "") + ordered.join(",");
      if (!cache.has(key)) cache.set(key, chart(features, ordered, op));
      const patch = cache.get(key);
      let run = runs.at(-1);
      if (run?.patch !== patch) {
        run = { patch, start: steps.length, word: [], starts: [], labels: { ...labels }, prefix: moves.slice(0, index) };
        runs.push(run);
      }
      // Reversing the ordered pair rotates the reference chart by π. U
      // commutes with this rotation, while the signed annular twist flips.
      for (const phase of S.expand([op.replace(/^[HDABR]/, "U")])) {
        const type = handle || full ? op[0] : phase.type;
        const sign = phase.type === "T" && pair[0] !== ordered[0] ? -phase.sign : phase.sign;
        const elementary = phase.type + (sign < 0 ? "-" : "");
        run.starts.push(run.word.length);
        run.word.push(elementary);
        // Store both half turns in the same normal form as H, while D
        // occupies just one playback step. Thus H H D⁻¹ cancels exactly.
        if (full) run.word.push(elementary);
        steps.push({ type, sign, index, pair: pair.slice(), op });
        if (type === "U") {
          const [a, b] = pair;
          [labels[a], labels[b]] = [labels[b], labels[a]];
        }
      }
    }
    const original = path.pieces.map(line => line.map(p => point(p.x, p.y)));
    const matrix = H.matrix(features, moves);
    function ready(i, prepareTrace=true) {
      const run = runs[i];
      if (!run.input) {
        let pieces = original;
        if (i > 0) {
          const prev = ready(i - 1);
          const state = runState(prev);
          pieces = state.k || state.j ? compact(features,join(image(prev.patch, prev.prepared, state), features)) : prev.input;
          if (coordinates) checkImage(pieces, H.matrix(features, run.prefix));
        }
        run.input = pieces;
      }
      if (prepareTrace) run.prepared ??= prepare(run.input,run.patch);
      return run;
    }
    function frame(time = steps.length, {preview=false}={}) {
      if (typeof time !== "number" || Number.isNaN(time)) throw new RangeError("Choose a playback time.");
      time = min(steps.length, max(time, 0));
      const step = steps[Math.floor(time)] ?? null;
      if (!runs.length) return { lines: original, features, labels, state: S.frame([]), patch: null, step };
      const index = runs.findLastIndex(run => run.start <= time);
      const boundary = index>0 && time===runs[index].start;
      const run = ready(index,!boundary), state = runState(run, time - run.start);
      // The planar cut is already represented by separate pieces. Disable
      // the reference engine's unrelated cut along the crosscap band.
      const split = (step?.type === "D" || step?.type === "A" || step?.type === "R") && state.cut;
      if (split) run.split ??= splitCollar(run.prepared, run.patch);
      // At a change of chart the previous image is already in world
      // coordinates. A zero-time trace only re-inserts redundant samples.
      let lines = boundary ? run.input :
        image(run.patch, split ? run.split : run.prepared, split ? { ...state, cut: false } : state, preview);
      if (time===steps.length && (state.k || state.j)) lines=compact(features,lines);
      if (time === steps.length) checkImage(lines, matrix);
      return { lines, features, labels: run.labels, state, patch: run.patch, step };
    }
    return { steps, duration: steps.length, frame, matrix, coordinates };
  }
  // Keep the reader independent of the DOM so the same file works in a
  // lesson, in the editor or in a batch of diagrams generated with Node.
  function readProject(text) {
    if (typeof text !== "string" || text.length > limits.bytes) throw new RangeError("Choose a project under 2 MB.");
    const data = JSON.parse(text);
    if (data?.version !== 1 || !Array.isArray(data.moves) || data.moves.length > limits.moves ||
        !Array.isArray(data.features) || data.features.length > limits.features || !Number.isFinite(data.time)) {
      throw new RangeError("Choose a valid Crosscap Lab project.");
    }
    // The app's two editor views are exclusive. Direct SDK callers can
    // still model a mixed surface with compile() and no editor metadata.
    const caps = data.features.some(f => f?.type === "crosscap");
    const handles = data.features.some(f => f?.type === "handle");
    if ((Object.hasOwn(data, "planar") && typeof data.planar !== "boolean") ||
        (caps && handles) || (data.planar === true && caps) || (data.planar === false && handles)) {
      throw new RangeError("Choose an orientable project with handles or a nonorientable project with crosscaps.");
    }
    const plan = compile(data.features, data.moves, data.path);
    if (data.time < 0 || data.time > plan.duration) throw new RangeError("Invalid playback time.");
    // Modern saves may use a reduced word or successive tightened inputs.
    // Sampling the unreduced prefix here could exhaust the budget before
    // the corresponding playback schedule even exists.
    if (data.display?.relations!==true && !(data.display?.each && data.display?.tightened))
      plan.frame(data.time);
    return data;
  }
  const api = Object.freeze({ base, add, addHandle, check, chart, compile, example, readProject, limits, presets: Paths.presets,
    sew: (features, lines) => join(lines.map(line => line.slice()), features),
    simple, next: Pen.next, validate: Pen.validate, coordinates: H.coordinates });
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.CrosscapLab = api;
})();
