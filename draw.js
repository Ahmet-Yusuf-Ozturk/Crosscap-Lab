// Drawing is performed on the original, stationary disk. A seam crossing
// ends the current piece. The next click continues at the identified point.
(function () {
  "use strict";
  const { point, centers, r, radius, distance } =
    typeof module === "undefined" ? globalThis.Surface : require("./engine.js");
  const standard = centers.map(x => ({ type: "crosscap", x, y: 0, r }));
  const snap = 0.06, epsilon = 1e-9;
  const finite = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
  const isSeam = f => f.type === "crosscap" || f.type === "handle";
  const choose = "Choose an arc or a closed curve.";
  const endpoint = "An arc must end on a boundary or puncture.";
  const avoidBoundary = "Keep the path away from the boundary except at arc endpoints.";
  const avoidPuncture = "Go around the puncture or end an arc there.";
  const avoidCrosscap = "Cross a crosscap only by joining opposite rim points.";
  const avoidHandle = "Continue on the matching rim of the handle.";

  function otherSide(f, p, features) {
    if (f.type === "crosscap") return point(2 * f.x - p.x, 2 * f.y - p.y);
    // Handle rims are glued by reflection in their local horizontal axes.
    const mate = features.find(g => g.type === "handle" && g.id === f.mate);
    if (!mate || mate === f || mate.mate !== f.id || Math.abs(mate.r - f.r) > epsilon) return null;
    return point(mate.x + (p.x - f.x), mate.y - (p.y - f.y));
  }

  function pairedPoint(p, features) {
    const f = features.find(g => isSeam(g) && Math.abs(distance(p, g) - g.r) <= epsilon);
    return f && otherSide(f, p, features);
  }

  // A puncture has zero geometric radius. The snap radius is only used for
  // locating endpoints with the pointer, never for testing intersections.
  function arcTarget(cursor, a, features) {
    const magnitude = radius(cursor);
    const outer = () => point(cursor.x / magnitude, cursor.y / magnitude);
    if (magnitude >= 1) return outer();
    let best = 1 - magnitude, target = best <= snap + epsilon ? outer() : null;
    for (const f of features) {
      if (isSeam(f)) continue;
      const d = distance(cursor, f), gap = d - f.r;
      if (gap > snap + epsilon || gap >= best) continue;
      best = gap;
      if (f.type === "puncture") {
        target = point(f.x, f.y);
      } else if (a && gap < 0) {
        // A click inside a boundary hole lands on its first visible rim.
        target = firstEntry(a, cursor, [f])?.at ?? cursor;
      } else {
        const angle = Math.atan2(cursor.y - f.y, cursor.x - f.x);
        target = point(f.x + f.r * Math.cos(angle), f.y + f.r * Math.sin(angle));
      }
    }
    return target ?? (!a && magnitude >= 0.05 ? outer() : null);
  }

  function firstEntry(a, b, features) {
    const length = distance(a, b);
    if (length <= epsilon) return null;
    const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
    let hit = null;
    for (const f of features) {
      // Resolve the vector to the center along and across this segment.
      const along = (f.x - a.x) * dx + (f.y - a.y) * dy;
      const across = (f.x - a.x) * dy - (f.y - a.y) * dx;
      if (along <= epsilon) continue;
      let s = along;
      if (f.type === "puncture") {
        if (Math.abs(across) > epsilon) continue;
      } else {
        if (distance(a, f) <= f.r + epsilon) return { inward: true, f };
        const depth = f.r * f.r - across * across;
        if (depth < -Number.EPSILON) continue;
        // A tangent can touch a seam without crossing it.
        if (depth <= Number.EPSILON && isSeam(f)) continue;
        if (depth > Number.EPSILON) s -= Math.sqrt(depth);
      }
      if (s > length + epsilon || (hit && s >= hit.s)) continue;
      hit = { f, s, at: point(a.x + s * dx, a.y + s * dy) };
    }
    return hit;
  }

  function pointError(p, isEndpoint, features) {
    if (!finite(p) || radius(p) > 1 + epsilon) return "Keep the path inside the disk.";
    let anchored = radius(p) >= 1 - epsilon;
    if (anchored && !isEndpoint) return avoidBoundary;
    for (const f of features) {
      const gap = distance(p, f) - f.r;
      if (gap > epsilon) continue;
      if (isSeam(f)) {
        if (gap < -epsilon) return "Choose a point outside the " + f.type + ".";
      } else {
        if (gap < -epsilon || !isEndpoint) return f.type === "puncture" ? avoidPuncture : avoidBoundary;
        anchored = true;
      }
    }
    return isEndpoint && !anchored ? endpoint : "";
  }

  function seam(a, b, features) {
    const exit = pairedPoint(a, features);
    return exit && distance(exit, b) <= epsilon;
  }

  function validate(kind, pieces, features = standard) {
    const arc = kind === "arc";
    if (!arc && kind !== "curve") return choose;
    if (!Array.isArray(pieces) || !pieces.length ||
        pieces.some(line => !Array.isArray(line) || line.length < 2)) return "Finish the path first.";
    for (let i = 0; i < pieces.length; i++) {
      const line = pieces[i];
      for (let j = 0; j < line.length; j++) {
        const b = line[j];
        const isEnd = (i === 0 && j === 0) || (i === pieces.length - 1 && j === line.length - 1);
        const error = pointError(b, arc && isEnd, features);
        if (error) return error;
        if (!j) {
          if (i && !seam(pieces[i - 1].at(-1), b, features)) {
            return "Join matching points on a handle or opposite points on a crosscap.";
          }
          continue;
        }
        const a = line[j - 1];
        if (distance(a, b) <= epsilon) return "Choose a different point.";
        const hit = firstEntry(a, b, features);
        if (hit && (hit.inward || distance(hit.at, b) > epsilon)) {
          if (hit.f.type === "crosscap") return avoidCrosscap;
          if (hit.f.type === "handle") return avoidHandle;
          return hit.f.type === "puncture" ? avoidPuncture : avoidBoundary;
        }
      }
    }
    const start = pieces[0][0], end = pieces.at(-1).at(-1);
    if (distance(start, end) <= epsilon) {
      if (arc && !features.some(f => f.type === "puncture" && distance(f, start) <= epsilon)) {
        return "Choose a different endpoint.";
      }
      if (pieces.length === 1 && pieces[0].length < 4) return "Add another point before closing.";
    } else if (!arc && !seam(end, start, features)) {
      return "Close the curve at its starting point.";
    }
    return "";
  }

  function next(kind, pieces, cursor, features = standard) {
    const reject = error => ({ pieces, done: false, error });
    const finish = updated => {
      const error = validate(kind, updated, features);
      return error ? reject(error) : { pieces: updated, done: true };
    };
    const arc = kind === "arc";
    if (!arc && kind !== "curve") return reject(choose);
    if (!finite(cursor)) return reject("Choose a point on the disk.");
    const a = pieces.at(-1)?.at(-1);
    const target = arc ? arcTarget(cursor, a, features) : null;
    if (!pieces.length) {
      if (arc && !target) return reject("Start on a boundary or puncture.");
      const start = target ?? point(cursor.x, cursor.y);
      const error = pointError(start, arc, features);
      return error ? reject(error) : { pieces: [[start]], done: false };
    }

    const start = pieces[0][0], last = pieces.at(-1);
    // A curve started on a seam can close at either representative.
    const alternate = !arc && pairedPoint(start, features);
    const close = alternate && distance(cursor, alternate) < distance(cursor, start) ? alternate : start;
    const done = arc ? !!target : distance(cursor, close) <= snap + epsilon;
    const b = done ? (target ?? close) : point(cursor.x, cursor.y);
    if (radius(b) > 1 + epsilon) return reject("Keep the curve inside the outer boundary.");
    if (distance(a, b) <= epsilon) return reject("Choose a different point.");

    const hit = firstEntry(a, b, features);
    if (hit?.inward) return reject("Continue away from the rim at the marked point.");
    const extend = end => [...pieces.slice(0, -1), [...last, end]];
    // An intended final click can hit a seam first. Only the first crossing
    // is committed, even if the click lies beyond several rims.
    if (hit && isSeam(hit.f) && (arc || !done || distance(hit.at, b) > epsilon)) {
      const updated = extend(hit.at);
      const exit = otherSide(hit.f, hit.at, features);
      if (!exit) return reject("The handle needs a matching rim.");
      if (!arc && distance(exit, start) <= epsilon) return finish(updated);
      updated.push([exit]);
      return { pieces: updated, done: false };
    }
    if (hit && distance(hit.at, b) > epsilon) {
      return reject(hit.f.type === "puncture" ? avoidPuncture : avoidBoundary);
    }
    if (done) return finish(extend(b));
    const error = pointError(b, false, features);
    return error ? reject(error) : { pieces: extend(b), done: false };
  }

  if (typeof module !== "undefined") module.exports = { next, validate };
  else globalThis.Pen = { next, validate };
})();
