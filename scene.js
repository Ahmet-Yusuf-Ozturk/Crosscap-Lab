// The surface is drawn in a flattened disk. This projection only affects the
// illustration. Its strictly increasing vertical coordinate is inverted for input.
(function () {
  "use strict";
  const Surface = typeof module === "undefined" ? globalThis.Surface : require("./engine.js");
  const { d, r, point, radius, distance, rotate, centers, PI, TAU, series, trace, presets } = Surface;
  const { sin, cos, abs, sqrt, hypot, max } = Math;
  const $ = id => document.getElementById(id);
  const flatten = 0.54, size = 500;
  const vertical = t => flatten * t + 0.26 * sin(PI * t) / PI;
  const fmt = n => Math.round(n * 10) / 10;
  function project(p) {
    const h = sqrt(max(0, 1 - p.x * p.x));
    return point(size * p.x, -size * (h > 1e-6 ? h * vertical(p.y / h) : p.y * flatten));
  }
  function unproject(p) {
    const x = p.x / size, v = -p.y / size;
    const h = sqrt(max(0, 1 - x * x));
    if (abs(v) >= h * flatten) return point(x, v / flatten);
    let lo = -1, hi = 1;
    for (let i = 0; i < 30; i++) {
      const t = (lo + hi) / 2;
      if (h * vertical(t) < v) lo = t;
      else hi = t;
    }
    return point(x, h * (lo + hi) / 2);
  }

  // Polar grid in the coordinate (z² - a²)/(1 - a²z²). Level sets wrap
  // the two seams separately before merging into the outer boundary.
  function meshLines() {
    const a = 0.345 ** 2;
    function inverse(rho, theta) {
      const x = rho * cos(theta), y = rho * sin(theta);
      const denom = (1 + a * x) ** 2 + (a * y) ** 2;
      const u = ((a + x) * (1 + a * x) + a * y * y) / denom;
      const v = y * (1 - a * a) / denom, m = hypot(u, v);
      return point(sqrt(max(0, (m + u) / 2)), Math.sign(y) * sqrt(max(0, (m - u) / 2)));
    }
    const lines = [];
    function add(half) {
      lines.push(half, half.map(({ x, y }) => point(-x, -y)));
    }
    for (let i = 0; i <= 28; i++) {
      const rho = (0.277 + 0.707 * i / 28) ** 2;
      add(series(140, t => inverse(rho, (2 * t - 1) * PI - 0.6 * sin(TAU * t))));
    }
    const rings = lines.length;
    // The mesh is a reference grid, recomputed for the current seam
    // positions. Shoot its transverse lines from fixed boundary points.
    return angle => {
      lines.length = rings;
      for (let i = 0; i < 40; i++) {
        const u = TAU * (i + 0.5) / 40 - 2 * angle;
        const theta = Math.atan2((1 - a * a) * sin(u), (1 + a * a) * cos(u) - 2 * a);
        add(series(43, t => inverse(0.063 + t ** 1.6 * 0.937, theta)));
      }
      return lines;
    };
  }
  const lattice = meshLines();
  const radial = (cx, cy, rx, ry, fill, rest = "") =>
    '<ellipse cx="' + fmt(cx) + '" cy="' + fmt(cy) + '" rx="' + fmt(rx) + '" ry="' + fmt(ry) + '" fill="' + fill + '" ' + rest + '/>';
  const dot = (p, R, color, stroke, width) =>
    radial(p.x, p.y, R, R, color, 'stroke="' + stroke + '" stroke-width="' + width + '"');
  const label = (p, text, fontSize, color, halo = "#f8faf9") =>
    '<text x="' + fmt(p.x) + '" y="' + fmt(p.y) + '" text-anchor="middle" dominant-baseline="central"' +
    ' font-family="Georgia,Times New Roman,serif" font-size="' + fontSize + '" font-style="italic" fill="' +
    color + '" stroke="' + halo + '" stroke-width="6" stroke-linejoin="round" paint-order="stroke">' + text + '</text>';
  const xy = p => fmt(p.x) + " " + fmt(p.y);
  // Compress densely sampled polylines only in the illustration. Advance
  // inside a thin strip until the path bends or doubles back, keeping both
  // endpoints of every piece. Engine coordinates remain untouched.
  function densePath(line) {
    const tolerance = 0.06;
    let origin = project(line[0]), last = origin, vx = 0, vy = 0, along = 0;
    let path = "M" + xy(origin);
    for (let i = 1; i < line.length; i++) {
      const p = project(line[i]);
      let x = p.x - origin.x, y = p.y - origin.y;
      const advance = x * vx + y * vy;
      if (abs(x * vy - y * vx) > tolerance || advance < along - tolerance) {
        path += "L" + xy(last);
        origin = last;
        x = p.x - origin.x;
        y = p.y - origin.y;
        vx = vy = 0;
      }
      if (!vx && !vy) {
        const extent = sqrt(x * x + y * y);
        if (extent > tolerance) {
          vx = x / extent;
          vy = y / extent;
        }
        along = extent;
      } else along = max(along, advance);
      last = p;
    }
    return path + "L" + xy(last);
  }
  function data(lines, angle = 0, compress = true) {
    let s = "";
    const c = cos(angle), a = sin(angle);
    for (const line of lines) {
      if (compress && !angle && line.length >= 300) {
        s += densePath(line);
        continue;
      }
      let start = true;
      for (const p of line) {
        const q = project(angle ? point(p.x * c - p.y * a, p.x * a + p.y * c) : p);
        s += (start ? "M" : "L") + xy(q);
        start = false;
      }
    }
    return s;
  }
  function stroke(path, color, width, attrs = "") {
    return '<path d="' + path + '" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="' +
      color + '" stroke-width="' + width + '" ' + attrs + '/>';
  }
  const orange = "#ed5028";
  const paint = `
    <linearGradient id="jade" x1="0" y1="0.05" x2="0.2" y2="1">
      <stop stop-color="#e4f6ec"/><stop offset="0.44" stop-color="#ccf0e4"/>
      <stop offset=".8" stop-color="#b3e3d6"/><stop offset="1" stop-color="#84c9bd"/>
    </linearGradient>
    <radialGradient id="glaze" cx=".47" cy=".45" r=".58">
      <stop stop-color="#f8fff9" stop-opacity=".65"/><stop offset=".64" stop-color="#f7fffa" stop-opacity=".14"/>
      <stop offset=".9" stop-color="#007868" stop-opacity=".06"/><stop offset="1" stop-color="#00605b" stop-opacity=".33"/>
    </radialGradient>
    <radialGradient id="sink">
      <stop stop-color="#145951"/><stop offset=".42" stop-color="#307f73" stop-opacity=".78"/>
      <stop offset=".59" stop-color="#4fb6a5" stop-opacity=".55"/>
      <stop offset=".8" stop-color="#62b7a3" stop-opacity=".16"/>
      <stop offset="1" stop-color="#4eb39e" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="inner" x2=".14" y2="1">
      <stop stop-color="#d1e9e3"/><stop offset=".28" stop-color="#edf7f3"/><stop offset="1" stop-color="#f9fbfa"/>
    </linearGradient>
    <radialGradient id="handleWell" cx=".5" cy=".54" r=".55">
      <stop stop-color="#fcfaff"/><stop offset=".63" stop-color="#f1edff"/>
      <stop offset=".83" stop-color="#e3dbff"/><stop offset="1" stop-color="#b6a4eb"/>
    </radialGradient>
    <filter id="shadow" x="-20%" y="-40%" width="140%" height="200%">
      <feGaussianBlur stdDeviation="14"/>
    </filter>
    <marker id="head" viewBox="0 0 14 14" refX="10.5" refY="7" markerWidth="5.9" markerHeight="5.9" orient="auto-start-reverse">
      <path d="M1 1L13 7 1 13 4 7Z" fill="#09675f" stroke="#09675f" stroke-linejoin="round"/>
    </marker>
    <marker id="handleHead" viewBox="0 0 14 14" refX="10.5" refY="7" markerWidth="5.5" markerHeight="5.5" orient="auto">
      <path d="M1 1L13 7 1 13 4 7Z" fill="#553591" stroke="#553591" stroke-linejoin="round"/>
    </marker>
  `;
  const sheet = radial(0, 18, 488, 268, "#114e44", 'opacity=".16" filter="url(#shadow)"') +
    radial(0, 3, 499.8, 270, "#367e75") + radial(0, 0, 500, 270, "url(#jade)") +
    radial(0, 0, 500, 270, "url(#glaze)") +
    radial(0, 0, 499.7, 269.7, "none", 'stroke="#246859" stroke-width="2.7"') +
    radial(0, 0, 496.9, 266.9, "none", 'stroke="#f0fffa" stroke-width="2" opacity=".74"');
  // Clip the sheet itself so that boundary components remain transparent in
  // the exported SVG, even against a background of a different color.
  const rectangle = "M-620-410H620V410H-620Z";
  const clips = '<clipPath id="inside"><ellipse rx="498" ry="269"/></clipPath>' +
    '<clipPath id="perforated"><path id="openings" clip-rule="evenodd" d="' + rectangle + '"/></clipPath>';
  const gridStyle = 'fill="none" stroke="#206f62" stroke-width="1" opacity=".37"';
  const escapeXML = s => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const subscript = s => escapeXML(s).replace(/\d/g, n => "₀₁₂₃₄₅₆₇₈₉"[n]);
  const shift = (p, dx, dy) => point(p.x + dx, p.y + dy);
  const clamp = (x, lo, hi) => Math.min(hi, max(lo, x));

  // A square grid bowed onto the disk. Its cells remain fixed as the
  // selected pair moves, so it also serves as a reference for the motion.
  let customMesh, lastAngle, standardMesh;
  function grid(standard, angle) {
    if (standard) {
      if (angle !== lastAngle) {
        standardMesh = data(lattice(angle), angle);
        lastAngle = angle;
      }
      return standardMesh;
    }
    if (!customMesh) {
      const lines = [];
      const map = (x, y) => point(x * sqrt(1 - y * y / 2), y * sqrt(1 - x * x / 2));
      for (let i = -19; i <= 19; i++) {
        const u = i / 20;
        lines.push(series(64, t => map(u, t * 2 - 1)), series(64, t => map(t * 2 - 1, u)));
      }
      customMesh = data(lines);
    }
    return customMesh;
  }

  // The same parametrization draws the moving rim, both diameter guides
  // and the orientation arrows. A chart can bend a circular rim substantially.
  function featureMap(feature, patch, angle) {
    const i = patch ? patch.pair.indexOf(feature.id) : -1;
    if (i < 0 && feature.type === "puncture") return () => feature;
    if (i < 0) return (a, scale = 1) => shift(feature, scale * feature.r * cos(a), scale * feature.r * sin(a));
    return (a, scale = 1) => {
      const localAngle = a - (patch.rotation || 0);
      return patch.toWorld(rotate(
        point(centers[i] + scale * r * cos(localAngle), scale * r * sin(localAngle)), angle));
    };
  }
  // Near a detour the chart's vertical scale can change quickly. Refine
  // the moving guides in parameter space before projecting to the screen.
  function sampleChart(n, fn) {
    const result = [fn(0)];
    function segment(t0, t1, a, b, p, depth) {
      const t = (t0 + t1) / 2, m = fn(t), q = project(m);
      if (depth < 10 && hypot(q.x - (a.x + b.x) / 2, q.y - (a.y + b.y) / 2) > 0.12) {
        segment(t0, t, a, q, m, depth + 1);
        segment(t, t1, q, b, p, depth + 1);
      } else result.push(p);
    }
    let a = project(result[0]);
    for (let j = 1; j <= n; j++) {
      const p = fn(j / n), b = project(p);
      segment((j - 1) / n, j / n, a, b, p, 0);
      a = b;
    }
    return result;
  }
  const selection = "#c85b15";
  // A project's stable IDs can have gaps. Number pairs in the same order
  // as the homology basis, with the first listed rim carrying the plus sign.
  function handleNames(features) {
    const names = {};
    let rank = 0;
    for (const f of features) {
      if (f.type !== "handle" || Object.hasOwn(names, f.id)) continue;
      const name = subscript("h" + ++rank);
      names[f.id] = name + "⁺";
      names[f.mate] = name + "⁻";
    }
    return names;
  }
  // Reflecting the vertical offset takes an arrow on one rim to an arrow
  // on its mate. Both rims stay fixed, including during twists about a handle.
  function handleRim(rim, edge, scale, positive) {
    const lip = data([series(96, t => edge(TAU * t, 0.88))]) + "Z";
    let s = '<path d="' + rim + '" fill="url(#handleWell)" stroke="#7253b5" stroke-width="3.3"/>' +
      stroke(lip, "#fdfbff", 2, 'opacity=".9"');
    for (const start of [PI / 2, 3 * PI / 2]) {
      const arrow = series(32, t => edge((positive ? 1 : -1) * (start + 1.04 * (t - 0.5))));
      s += stroke(data([arrow]), "#553591", fmt(3.5 * scale), 'marker-end="url(#handleHead)"');
    }
    return s;
  }

  function surface(frame, opts) {
    const { features, labels = {} } = frame;
    const patch = opts.editing ? null : frame.patch;
    const angle = patch ? frame.state.angle : 0;
    const standard = patch ? patch.standard : features.length === 2 &&
      centers.every(x => features.some(f => f.type === "crosscap" && f.x === x && f.y === 0 && f.r === r));
    const showNames = opts.labels || opts.editing;
    const handleLabels = handleNames(features);
    let shading = "", caps = "", cutouts = "", names = "";
    const roundCaps = [], handles = [], obstacles = [];
    const points = features.filter(f => f.type === "puncture").map(f =>
      ({id: f.id, pos: project(featureMap(f, patch, angle)(0, 0))}));
    for (const f of features) {
      const selected = opts.highlight?.includes(f.id);
      const handle = f.type === "handle", boundary = f.type === "boundary";
      const name = handle ? handleLabels[f.id]
        : subscript(opts.editing ? f.id : labels[f.id] || f.id);
      const edge = featureMap(f, boundary || handle ? null : patch, angle);
      const center = edge(0, 0), c = project(center);
      if (f.type === "puncture") {
        let nearest = null, gap = Infinity;
        for (const item of points) {
          if (item.id === f.id) continue;
          const g = distance(c, item.pos);
          if (g < gap) { gap = g; nearest = item.pos; }
        }
        const dotRadius = clamp(0.35 * gap, 1.4, 8);
        shading += radial(c.x, c.y, 24, 19, "url(#sink)", 'opacity=".75"');
        if (selected) caps += dot(c, 15, "none", selection, 4);
        caps += dot(c, dotRadius, "#173e3c", "#f6fffd", Math.min(2.6, dotRadius * 0.4));
        const pos = gap < 57
          ? shift(c, c.x > nearest.x ? 21 : -21, c.y > nearest.y ? 20 : -20)
          : shift(c, c.x > 370 ? -21 : 21, c.y < -200 ? 20 : -20);
        if (showNames) names += label(pos, name, 23, "#183e3c", "#e2f5ef");
        obstacles.push({ ...c, size: 10, puncture: true }, { ...pos, size: showNames ? 12 : 0 });
        continue;
      }
      const moving = !handle && patch?.pair.includes(f.id) && !standard && abs(sin(angle)) > 1e-8;
      const sample = moving ? sampleChart : series;
      const samples = sample(128, t => edge(TAU * t));
      const rim = data([samples]) + "Z";
      let rx = 0, ry = 0, inner = Infinity;
      for (let j = 0; j < samples.length; j += 4) {
        const q = project(samples[j]);
        rx = max(rx, abs(q.x - c.x));
        ry = max(ry, abs(q.y - c.y));
        inner = Math.min(inner, distance(c, q));
      }
      const scale = clamp(inner / 50, 0.52, 1);
      obstacles.push({ ...c, size: inner });
      shading += radial(c.x, c.y, rx * 2.1, ry * 2.1, "url(#sink)");
      caps += stroke(rim, "#ecfff6", 7, 'opacity=".9"');
      if (selected) caps += stroke(rim, "#fff4d7", 14) + stroke(rim, selection, 9);
      if (handle) {
        const positive = name.endsWith("⁺");
        if (positive) {
          const mate = features.find(h => h.id === f.mate);
          if (mate) handles.push([f, mate]);
        }
        caps += handleRim(rim, edge, scale, positive);
      } else if (boundary) {
        cutouts += rim;
        const lip = data([series(96, t => edge(TAU * t, 0.90))]) + "Z";
        caps += stroke(rim, "#235e58", 2.8) + stroke(lip, "#69988e", 1.5);
      } else {
        if (!moving && inner > 32) roundCaps.push({ ...center, r: distance(center, edge(0)) });
        caps += '<path d="' + rim + '" fill="url(#inner)" stroke="#115d55" stroke-width="3.5"/>';
        for (const q of [PI / 4, 3 * PI / 4]) {
          caps += stroke(data([sample(24, t => edge(q, 1 - 2 * t))]),
            "#146a5d", 2.7, 'opacity=".86"');
        }
        for (const s of [0, PI]) {
          const arrow = sample(32, t => edge(s + PI / 2 + 0.68 * (t - 0.5)));
          caps += stroke(data([arrow]), "#09675f", fmt(3.25 * scale),
            'marker-end="url(#head)"');
        }
      }
      if (showNames) {
        const outside = inner < 16;
        if (!boundary && !handle && !outside) names += dot(c, 25 * scale, "#f2f9f6", "none", 0);
        const pos = outside ? shift(c, 0, -ry - 16) : shift(c, 1, -2 * scale);
        names += label(pos, name, outside ? 21 : fmt((boundary || handle ? 29 : 34) * scale),
          selected ? "#9d420e" : handle ? "#4f3487" : "#0d4b43",
          handle ? "#f4efff" : boundary ? "#f8faf9" : "#f2f9f6");
      }
    }
    // Dense winding can cover the puncture dots and their labels. In
    // this view place them above the linework, below endpoint markers.
    const front=opts.inkScale<.65 && points.length===features.length && !opts.drawing;
    return { shading: '<g clip-path="url(#inside)">' + shading + '</g>',
      caps: front ? "" : caps + names, marks: front ? caps + names : "",
      grid: opts.mesh ? grid(standard, angle) : "", cutouts, roundCaps, handles, obstacles };
  }

  function motion(frame, opts) {
    const { patch, step, state } = frame;
    if (!patch || !step || opts.drawing || opts.editing || !opts.labels) return "";
    if (step.type === "A" || step.type === "B") {
      const guide = patch.guide || [sampleChart(160, t =>
        patch.toWorld(rotate(point(patch.cutRadius, 0), TAU * t)))];
      const cut = data(guide);
      // A follows the first rim counterclockwise. B runs from one rim to
      // the other. An inverse reverses the arrow, not the gluing directions.
      const line = guide[0], i = Math.floor(line.length / 2);
      const span = max(1, Math.round(line.length / 22));
      const segment = line.slice(i - span, i + span + 1);
      if (step.sign < 0) segment.reverse();
      return stroke(cut, "#fdfbff", 5.5, 'opacity=".9"') +
        stroke(cut, "#553591", 2.7, 'stroke-dasharray="8 8"') +
        stroke(data([segment]), "#553591", 3, 'marker-end="url(#handleHead)"');
    }
    if (step.type === "D" || step.type === "R") {
      const cut = data([sampleChart(180, t =>
        patch.toWorld(rotate(point(patch.cutRadius, 0), TAU * t)))]);
      return stroke(cut, "#f0fff8", 5, 'opacity=".82"') +
        stroke(cut, "#105c54", 2.7, 'stroke-dasharray="8 8"');
    }
    if (step.type === "T") {
      const alpha = data(presets.curve[2].pieces.map((line, i) => sampleChart(128, t =>
        patch.toWorld(t === 1 ? line.at(-1) : Surface.band(PI * (i + t), 0)))));
      const at = x => project(patch.toWorld(point(x, r + d)));
      const a = at(-0.01), b = at(0.01);
      const scale = 19 / max(distance(a, b), 1e-8);
      const anchor = shift(at(0), scale * (b.y - a.y), scale * (a.x - b.x));
      return stroke(alpha, "#f0fff8", 5, 'opacity=".82"') +
        stroke(alpha, "#105c54", 2.7, 'stroke-dasharray="8 8"') +
        label(anchor, "α", 27, "#145d54", "#dcf5eb");
    }
    let arrows = "";
    for (const start of [0, PI]) {
      const curve = sampleChart(64, t => {
        const u = start + state.angle + step.sign * (0.8 + (PI - 1.6) * t);
        return patch.toWorld(point(d * cos(u), d * sin(u)));
      });
      arrows += stroke(data([curve]), "#09675f", 3.2,
        'stroke-dasharray="9 10" marker-end="url(#head)" opacity=".9"');
    }
    return arrows;
  }
  function badge(p, n, size, color) {
    return dot(p, size, color, "#fff", 1.8) +
      '<text x="' + fmt(p.x) + '" y="' + fmt(p.y) + '" fill="white" font-family="Arial,sans-serif"' +
      ' font-weight="bold" font-size="' + Math.round(1.46 * size) +
      '" text-anchor="middle" dominant-baseline="central">' + n + '</text>';
  }
  function pairedMarkers(lines, caps) {
    const markers = [];
    for (const c of caps) {
      const pairs = [];
      for (const [i, line] of lines.entries()) {
        const a = line.at(-1), b = lines[(i + 1) % lines.length][0];
        if (abs(distance(a, c) - c.r) < 0.0002 &&
            hypot(a.x + b.x - 2 * c.x, a.y + b.y - 2 * c.y) < 0.0002)
          pairs.push([a, b]);
      }
      if (pairs.length < 2 || pairs.length > 4) continue;
      const positions = pairs.flat().map(p => project(point(c.x + (p.x - c.x) * 0.73, c.y + (p.y - c.y) * 0.73)));
      if (positions.some((p, i) => positions.slice(i + 1).some(q => distance(p, q) < 20))) continue;
      for (const [i, p] of positions.entries()) {
        markers.push(badge(p, Math.floor(i / 2) + 1, 11, "#bd401e"));
      }
    }
    return markers.join("");
  }

  // Include the last-to-first jump of a closed curve. A single planar
  // piece can represent a whole loop going once through a handle.
  function handleMarkers(lines, handles) {
    let s = "";
    const inside = (p, f) => project(shift(f, 0.61 * (p.x - f.x), 0.61 * (p.y - f.y)));
    for (const [f, mate] of handles) {
      let positions = [];
      const onRim = [];
      let size = 10;
      for (const [i, line] of lines.entries()) {
        let a = line.at(-1), b = lines[(i + 1) % lines.length][0];
        if (abs(distance(a, mate) - mate.r) < 0.0002) [a, b] = [b, a];
        if (abs(distance(a, f) - f.r) > 0.0002 ||
            distance(b, shift(mate, a.x - f.x, f.y - a.y)) > 0.0002) continue;
        const p = inside(a, f), q = inside(b, mate);
        size = Math.min(size, 0.34 * distance(p, project(f)), 0.34 * distance(q, project(mate)));
        positions.push(p, q);
        onRim.push(project(a), project(b));
        if (positions.length > 12) break;
      }
      // At oblique angles a badge inside the rim can hide its label.
      // Overlay the existing endpoint dot instead when there is room.
      if (size < 7 && size >= 4.4) {
        positions = onRim;
        size = 8;
      }
      if (size < 7 || positions.length > 12) continue;
      for (let i = 0; i < positions.length; i += 2) {
        const p = positions[i], q = positions[i + 1];
        // Never label just one side or choose arbitrarily between two
        // unresolved crossings. Other separated pairs can still be traced.
        const crowded = positions.some((v, j) => j !== i && j !== i + 1 &&
          Math.min(distance(v, p), distance(v, q)) < 2 * size + 2);
        if (crowded) continue;
        const n = i / 2 + 1;
        s += badge(p, n, fmt(size), "#553591") + badge(q, n, fmt(size), "#553591");
      }
    }
    return s;
  }
  function endpointLabel(p, q, near, obstacles) {
    if (abs(radius(p) - 1) < 1e-6) {
      const len = hypot(p.x * flatten, p.y);
      return shift(q, 33 * p.x * flatten / len, -33 * p.y / len);
    }
    // At an interior endpoint, choose a side away from the arriving
    // segment and clear of nearby feature names and the other endpoint.
    let best, score = -Infinity;
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6;
      const candidate = shift(q, 30 * cos(a), 30 * sin(a));
      let value = distance(candidate, near) * 0.3 - sin(a);
      for (const ob of obstacles) value += Math.min(0, distance(candidate, ob) - ob.size - 15);
      if (value > score) { best = candidate; score = value; }
    }
    return best;
  }

  function pathInk(lines, path, opts, base) {
    if (!path) return base.marks;
    const scale=opts.inkScale ?? 1;
    let s = stroke(path, "#fffdf7", (opts.tidy ? 7.5 : 10)*scale, 'opacity=".98"') +
      stroke(path, orange, (opts.tidy ? 4.8 : 6.2)*scale) + base.marks;
    const obstacles = base.obstacles.slice();
    for (const [i, line] of lines.entries()) {
      for (const end of [0, 1]) {
        const p = end ? line.at(-1) : line[0], q = project(p);
        if (opts.kind === "arc" && (end ? i === lines.length - 1 : i === 0)) {
          s += dot(q, 9.5, "white", orange, 5);
          if (obstacles.some(ob => ob.puncture && distance(ob, q) < 0.01)) {
            s += dot(q, 5, "#173e3c", "none", 0);
          }
          if (opts.labels) {
            let near = q;
            for (let j = 1; j < line.length && distance(q, near) < 25; j++) {
              near = project(line[end ? line.length - 1 - j : j]);
            }
            const anchor = endpointLabel(p, q, near, obstacles);
            s += label(anchor, end ? "q" : "p", 30, "#ad3819");
            obstacles.push({ ...anchor, size: 18 });
          }
        } else {
          const neighbor = lines[(i + (end ? 1 : lines.length - 1)) % lines.length];
          if (distance(p, end ? neighbor[0] : neighbor.at(-1)) > 0.001)
            s += dot(q, 5.6, orange, "white", 2.4);
        }
      }
    }
    if (opts.labels) {
      if (lines.length > 1) s += pairedMarkers(lines, base.roundCaps);
      s += handleMarkers(lines, base.handles);
    }
    return s;
  }

  function layers(frame, options) {
    const opts = { labels: true, mesh: true, original: true, ...options };
    const base = surface(frame, opts);
    const lines = opts.drawing ? [] : (frame.lines || []).filter(line => line.length);
    const path = data(lines, 0, !opts.tidy || lines.reduce((n,l)=>n+l.length,0)>8000);
    const ghost = opts.original && opts.ghost && path && path !== opts.ghost
      ? stroke(escapeXML(opts.ghost), "#485d61", 3.6, 'opacity=".82" stroke-dasharray="9 9"') : "";
    let support = "";
    if (opts.support && frame.patch) {
      const edges = frame.patch.support ||
        [sampleChart(256, t => frame.patch.toWorld(point(cos(TAU * t), sin(TAU * t))))];
      const path = edges.map(edge => data([edge]) + "Z").join("");
      support = '<path d="' + path + '" stroke="#246399" stroke-width="2.8" fill="#4d8dc7" fill-opacity=".08" stroke-dasharray="6 6"/>';
    }
    return { base, overlay: support + motion(frame, opts), ghost, ink: pathInk(lines, path, opts, base) };
  }

  // Reuse the SVG elements and leave static layers intact while scrubbing.
  let lastBase, lastGhost, lastOverlay;
  function renderDisk(frame, opts) {
    const { base, overlay, ghost, ink } = layers(frame, opts);
    if (lastBase?.cutouts !== base.cutouts) {
      $("openings").setAttribute("d", rectangle + base.cutouts);
      $("sheet").setAttribute("clip-path", base.cutouts ? "url(#perforated)" : "none");
    }
    if (lastBase?.shading !== base.shading) $("depth").innerHTML = base.shading;
    if (lastBase?.grid !== base.grid) $("net").setAttribute("d", base.grid);
    if (lastBase?.caps !== base.caps) $("holes").innerHTML = base.caps;
    if (lastOverlay !== overlay) $("overlay").innerHTML = overlay;
    if (lastGhost !== ghost) $("reference").innerHTML = ghost;
    $("ink").innerHTML = ink;
    lastBase = base; lastGhost = ghost; lastOverlay = overlay;
  }

  // The same renderer can produce complete standalone diagrams without a DOM.
  function diskSVG(frame, opts = {}) {
    const { base, overlay, ghost, ink } = layers(frame, opts);
    const definitions = clips.replace(rectangle, rectangle + base.cutouts);
    const clip = base.cutouts ? ' clip-path="url(#perforated)"' : "";
    return '<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="696" viewBox="-560 -348 1120 696">' +
      '<title>' + escapeXML(opts.title || "Crosscap Lab") + '</title><defs>' + paint + definitions +
      '</defs><g' + clip + '>' + sheet + base.shading + '<path ' + gridStyle + ' d="' + base.grid +
      '"/>' + ghost + '</g>' + base.caps + overlay + ink + '</svg>';
  }

  // Compatibility with the original two-crosscap diagram API.
  const standardFeatures = centers.map((x, i) => ({ type: "crosscap", id: "c" + (i + 1), x, y: 0, r }));
  const standardPatch = { pair: ["c1", "c2"], toWorld: p => p, standard: true };
  function standardFrame(prepared, state, step) {
    return { features: standardFeatures, patch: standardPatch, state, step, lines: trace(prepared, state) };
  }
  function render(prepared, state, step, opts) {
    renderDisk(standardFrame(prepared, state, step), opts);
  }
  function svg(pieces, kind, word, time = Infinity, options = {}) {
    const prepared = Surface.subdivide(pieces);
    const step = Surface.expand(word)[Math.floor(max(time, 0))];
    return diskSVG(standardFrame(prepared, Surface.frame(word, time), step), {
      title: "Crosscap Lab · " + word.join(" → "), ...options, kind,
      ghost: data(prepared.map(line => line.map(q => q.p)))
    });
  }
  function draft(pieces, preview) {
    let s = "";
    if (preview && !preview.error) {
      s += stroke(data(preview.pieces), "#e0542e", 4, 'stroke-dasharray="7 7"');
      const future = preview.pieces.at(-1).at(-1);
      s += dot(project(future), 7, "#fff", orange, 3);
    }
    if (pieces.length) {
      s += stroke(data(pieces), "#fff", 9) + stroke(data(pieces), orange, 5);
      for (const piece of pieces) for (const p of piece) s += dot(project(p), 5, "#fff", orange, 2.6);
      s += dot(project(pieces[0][0]), 9, "#fff", orange, 4);
      s += dot(project(pieces.at(-1).at(-1)), 9, orange, "#fff", 3);
    }
    $("draft").innerHTML = s;
  }
  const Scene = { renderDisk, diskSVG, render, draft, data, project, unproject, svg, handleNames };
  if (typeof module !== "undefined") module.exports = Scene;
  else {
    $("paint").innerHTML = paint + clips;
    $("sheet").innerHTML = sheet + '<g id="depth"></g><path id="net" ' + gridStyle + '/><g id="reference"></g>';
    globalThis.Scene = Scene;
  }
})();
