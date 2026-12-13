// A view stores paths and words separately. Only the punctures and genuine
// boundary circles belong to both models. All coordinates are in the disk.
(function () {
  "use strict";
  const D = typeof module === "undefined" ? globalThis.CrosscapLab : require("./disk.js");
  const sharedFeature = f => f.type === "puncture" || f.type === "boundary";
  const eligible = (features, op) => op[0]==="R" ? [...features.filter(f=>f.type==="boundary"),{id:"outer",type:"boundary"}] :
    features.filter(f => op[0] === "D" ? sharedFeature(f) :
    op[0] === "H" ? f.type === "puncture" : /^[AB]/.test(op) ? f.type === "handle" : f.type === "crosscap");
  function pairFor(features, op, first) {
    const list = eligible(features,op);
    const a = list.find(f=>f.id===first) || list[0];
    if(op[0]==="R") return [a.id];
    if (!a || list.length<2) return [];
    return [a.id,a.type === "handle" ? a.mate : list.find(f=>f!==a).id];
  }
  function compatible(features, moves) {
    const kept = moves.filter(m => m.pair.every(id => eligible(features, m.op).some(f =>
      f.id === id && (f.type !== "handle" || m.pair.includes(f.mate)))));
    if (kept.length) return kept;
    for (const op of ["U", "A", "H", "D"]) {
      const pair = pairFor(features, op);
      if (pair.length === 2) return [{op, pair}];
    }
    if(features.some(f=>f.type==="boundary")) return [{op:"R",pair:pairFor(features,"R")}];
    return [];
  }
  function switchTo(planar, active, saved) {
    const other = saved || {features: planar ? [] : D.base(), moves: [], time: 0,
      paths: active.paths, kind: active.kind};
    let features = active.features.filter(sharedFeature);
    if (other.features.length) {
      const shared = new Map(features.map(f => [f.id, f]));
      features = other.features.filter(f => !sharedFeature(f) || shared.has(f.id)).map(f => {
        if (!sharedFeature(f)) return f;
        const replacement = shared.get(f.id);
        shared.delete(f.id);
        return replacement;
      });
      features.push(...shared.values());
    }
    // Never discard an edited layout if a newly placed point occupies a
    // hidden crosscap. Keep both workspaces independent after this conflict.
    try {
      D.check(features);
      if (features.length > D.limits.features) throw new RangeError();
    } catch {
      if (saved) return {...saved, separate: true};
      // A planar project may have no earlier crosscap layout. Offer the
      // unmodified planar features with the crosscap tool enabled.
      features = active.features.filter(sharedFeature);
    }
    const same = JSON.stringify(features) === JSON.stringify(other.features);
    const moves = compatible(features, saved ? other.moves : active.moves);
    return {...other, features, moves, time: same ? other.time : 0};
  }
  const api = {eligible, compatible, switchTo, pairFor};
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.Surfaces = api;
})();
