// Examples are source paths. They depend only on the placed features, never
// on the chosen generators or on the current animation frame.
(function () {
  "use strict";
  const Surface = typeof module === "undefined" ? globalThis.Surface : require("./engine.js");
  const Pen = typeof module === "undefined" ? globalThis.Pen : require("./draw.js");
  const { point, distance, radius, series, PI, TAU } = Surface;
  const { cos, sin, sqrt, min, max, abs, atan2 } = Math;
  const label = f => f.id.replace(/[0-9]/g, n => "₀₁₂₃₄₅₆₇₈₉"[n]);
  const direction = (a, b) => atan2(b.y - a.y, b.x - a.x);
  const offset = (p, angle, along, side = 0) => point(
    p.x + along * cos(angle) - side * sin(angle),
    p.y + along * sin(angle) + side * cos(angle));
  const rim = (f, angle) => offset(f, angle, f.r);

  // Solve |f + s (cos a, sin a)| = 1 for the positive root.
  function reach(f, a) {
    const dot = f.x * cos(a) + f.y * sin(a);
    return sqrt(1 - f.x * f.x - f.y * f.y + dot * dot) - dot;
  }

  function branch(f, a) {
    const length = reach(f, a) - f.r;
    return series(80, t => offset(f, a, f.r + length * t,
      min(0.075, length * 0.12) * sin(PI * t) ** 2));
  }

  // Find a roomy direction for an arc. At a crosscap both opposite rays
  // must be clear. A puncture or an inner boundary needs just one ray.
  function passage(f, features) {
    const through = f.type === "crosscap";
    let angle = 0, best = -Infinity;
    for (let i = 0; i < 64; i++) {
      const a = PI / 2 + i * (through ? PI : TAU) / 64;
      let gap = Infinity;
      for (const g of features) {
        if (g === f) continue;
        const x = g.x - f.x, y = g.y - f.y;
        if (!through && x * cos(a) + y * sin(a) <= 0) continue;
        gap = min(gap, abs(x * sin(a) - y * cos(a)) - g.r);
      }
      const score = gap < 0 ? gap : min(gap, 0.25) + 0.03 * reach(f, a);
      if (score > best) {
        best = score;
        angle = a;
      }
    }
    const curved = [branch(f, angle)];
    if (through) {
      curved[0].reverse();
      curved.push(branch(f, angle + PI));
    }
    if (!Pen.validate("arc", curved, features)) return curved;
    return curved.map(line => [line[0], line.at(-1)]);
  }

  // The same seam point is at angle a on the first rim and -a on its mate.
  // Start with vertical rays, then try tilting both around nearby obstacles.
  function handlePassage(f, g, features) {
    const pole = f.y >= g.y ? PI / 2 : -PI / 2;
    for (let i = 0; i < 64; i++) {
      const a = pole + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 64;
      const straight = [
        [offset(f, a, reach(f, a)), rim(f, a)],
        [rim(g, -a), offset(g, -a, reach(g, -a))]
      ];
      if (Pen.validate("arc", straight, features)) continue;
      const curved = [branch(f, a).reverse(), branch(g, -a)];
      return Pen.validate("arc", curved, features) ? straight : curved;
    }
    return null;
  }

  // A connector between reflected poles closes in the quotient. Facing
  // rims admit a straight connector. Otherwise approach the seams radially.
  function connector(f, g, features) {
    const pole = f.y < g.y || (f.y === g.y && f.x < g.x) ? 1 : -1;
    const length = distance(f, g);
    if (abs(f.y - g.y) >= f.r + g.r) {
      const line = [point(f.x, f.y + pole * f.r), point(g.x, g.y - pole * g.r)];
      if (!Pen.validate("curve", [line], features)) return [line];
    }
    for (const scale of [0.65, 0.4, 0.15, 1]) {
      for (const bias of [0, 0.25, -0.25]) {
        const line = series(160, t => {
          const h = t * t * (3 - 2 * t), k = 4 * t * (1 - t);
          const height = (1 - 2 * h) * f.r + length * scale * k * (1 - 2 * t);
          const dx = g.x - f.x, dy = g.y - f.y, bend = bias * k * k;
          return point(f.x + h * dx - bend * dy, f.y + h * dy + bend * dx + pole * height);
        });
        if (!Pen.validate("curve", [line], features)) return [line];
      }
    }
    return null;
  }

  function longitude(f, g, features) {
    const candidate = connector(f, g, features);
    // A smooth connector may wind differently around an angled rim or
    // another feature. Use the B chart's actual guide in that case.
    // Look up the chart lazily because the disk module also exposes presets.
    const disk = typeof module === "undefined" ? globalThis.CrosscapLab : require("./disk.js");
    if (!disk) return candidate;
    try {
      if (candidate && disk.coordinates(features, candidate, "curve")
        .every((v, i) => v === Number(features[i] === g))) return candidate;
      return disk.chart(features, [f.id, g.id], "B").guide;
    } catch (error) {
      // If the longitude chart is too narrow, retain other valid presets.
      if (!(error instanceof RangeError)) throw error;
      return null;
    }
  }

  // Stay in the collar separating this feature from every other one.
  function loop(f, features, oneSided) {
    let gap = 1 - radius(f) - f.r;
    for (const g of features) if (g !== f) gap = min(gap, distance(f, g) - f.r - g.r);
    const width = min(0.14, 0.55 * gap);
    if (!oneSided) return [series(160, t => offset(f, TAU * t, f.r + width))];
    // Radial departure and arrival at opposite representatives of one point.
    const a = atan2(f.y, f.x) - PI / 2;
    return [series(120, t => offset(f, a + PI * t * t * (3 - 2 * t), f.r + width * sin(PI * t)))];
  }

  function pairLoop(a, b, height) {
    const angle = direction(a, b), length = distance(a, b);
    return [1, -1].map(sign => series(120, t => {
      const h = (1 - sign * cos(PI * t)) / 2;
      return offset(a, angle, length * h, sign * ((1 - h) * a.r + h * b.r + height * sin(PI * t)));
    }));
  }

  function presets(features) {
    const result = { arc: [], curve: [] };
    function add(kind, name, pieces) {
      if (result[kind].length >= 12 || Pen.validate(kind, pieces, features)) return false;
      result[kind].push({ name, pieces });
      return true;
    }
    const caps = features.filter(f => f.type === "crosscap");
    const standard = Surface.centers.every(x => caps.some(f => f.x === x && f.y === 0 && f.r === Surface.r));
    if (standard) {
      for (const kind of ["arc", "curve"]) {
        for (const { name, pieces } of Surface.presets[kind]) add(kind, name, pieces);
      }
      if (features.length === 2) return result;
    }

    // Include each available feature type before filling the remaining slots.
    const handles = features.filter((f, i) => f.type === "handle" && features.findIndex(g => g.id === f.mate) > i);
    const groups = [caps, handles, features.filter(f => f.type === "puncture"), features.filter(f => f.type === "boundary")];
    const ordered = [...groups.map(group => group[0]).filter(Boolean), ...groups.flatMap(group => group.slice(1))];
    for (const f of ordered) {
      if (f.type === "handle") {
        const g = features.find(item => item.id === f.mate);
        const name = label({ id: "h" + (handles.indexOf(f) + 1) });
        if (result.arc.length < 12) add("arc", "Through handle " + name, handlePassage(f, g, features));
        if (result.curve.length < 12) {
          add("curve", "Longitude of " + name, longitude(f, g, features));
          add("curve", "Meridian of " + name, loop(f, features, false));
        }
        continue;
      }
      if (result.arc.length < 12) {
        add("arc", (f.type === "crosscap" ? "Through " : "From ") + label(f), passage(f, features));
      }
      if (result.curve.length < 12) {
        if (f.type === "crosscap") add("curve", "One-sided loop at " + label(f), loop(f, features, true));
        add("curve", "Around " + label(f), loop(f, features, false));
      }
      if (f === caps[0] && caps.length > 1 && !standard) {
        const g = caps[1], a = direction(f, g);
        const names = label(f) + " and " + label(g);
        add("arc", "Through " + names, [
          [offset(f, a + PI, reach(f, a + PI)), rim(f, a + PI)],
          [rim(f, a), rim(g, a + PI)],
          [rim(g, a), offset(g, a, reach(g, a))]
        ]);
        for (const scale of [0.4, 0.2, 0.07]) {
          if (add("curve", "Two-sided loop at " + names, pairLoop(f, g, scale * distance(f, g)))) break;
        }
      }
    }

    if (!caps.length || !result.arc.length) {
      add("arc", "Across the disk", [series(160, t => point(2 * t - 1, 0.32 * sin(TAU * t)))]);
      add("arc", "Vertical divider", [[point(0, -1), point(0, 1)]]);
    }
    // An outer collar always remains. Keep even the straight chords of the
    // sampled circle outside the largest feature radius measured from zero.
    const extent = features.reduce((s, f) => max(s, radius(f) + f.r), 0);
    const rho = (1 + extent) / 2;
    if (result.arc.length < 2) {
      const x = sqrt(1 - rho * rho);
      add("arc", "Near the boundary", [[point(-x, rho), point(x, rho)]]);
    }
    if (!result.curve.length) {
      const n = max(160, Math.ceil(PI / sqrt(1 - rho)));
      add("curve", features.length ? "Around all features" : "Circle", [
        series(n, t => point(rho * cos(TAU * t), rho * sin(TAU * t)))
      ]);
    }
    return result;
  }

  if (typeof module !== "undefined") module.exports = { presets };
  else globalThis.Paths = { presets };
})();
