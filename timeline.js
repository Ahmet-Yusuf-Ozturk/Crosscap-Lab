// The raw clock counts elementary maps. The playback clock adds two
// seconds of continuous shortening after each successful generator.
(function () {
  "use strict";
  const D = typeof module === "undefined" ? globalThis.CrosscapLab : require("./disk.js");
  const T = typeof module === "undefined" ? globalThis.Tighten : require("./tighten.js");
  const Morph = typeof module === "undefined" ? globalThis.Morph : require("./morph.js");
  const seconds = 5, settling = 2;
  const clamp = (t, duration) => {
    if (typeof t !== "number" || Number.isNaN(t)) throw new RangeError("Choose a playback time.");
    return Math.max(0, Math.min(t, duration));
  };
  const size = lines => lines.reduce((n, line) => n + line.length, 0);
  const saving = (length, lines) => length ? Math.max(0, 1 - T.length(lines) / length) : 0;
  function unchanged(lines, initial) {
    return lines.length === initial.length && lines.every((line, i) =>
      line.length === initial[i].length && line.every((p, j) =>
        Math.abs(p.x - initial[i][j].x) < 1e-10 && Math.abs(p.y - initial[i][j].y) < 1e-10));
  }
  // Skip layout work for a whole prefix that is explicitly undone. This
  // also covers long cancellation examples that would hit the sample cap
  // before reaching their inverse half. The original compiled map still
  // computes every point of these phases.
  function undonePrefix(moves) {
    const stack = [];
    let count = 0;
    for (const [i, move] of moves.entries()) {
      const top = stack.at(-1);
      const inverse = move.op.endsWith("-") ? move.op[0] : move.op + "-";
      if (top?.op === inverse && move.pair.every((id, k) => id === top.pair[k])) stack.pop();
      else stack.push(move);
      if (!stack.length) count = i + 1;
    }
    return count;
  }

  // Keep using an entire compiled suffix until a new representative has
  // been accepted. In particular, never recompile an intermediate cut.
  function mapFrame(source, t, options) {
    const frame = source.engine.frame(t - source.offset, options);
    if (!source.labels) return frame;
    const labels = {};
    for (const [id, value] of Object.entries(frame.labels)) labels[id] = source.labels[value];
    return { ...frame, labels, tidy: true };
  }

  function build(plan, features, moves, kind, onlyEnd, slides) {
    const { steps } = plan;
    const phases = [], starts = [], records = [], completed = [];
    const labels = Object.fromEntries(features.map(f => [f.id, f.id]));
    const undone = undonePrefix(moves);
    const long = moves.length>=4;
    const layoutKey = slides && JSON.stringify([features,kind,long]);
    const original = { engine: plan, offset: 0 };
    let source = original, initial;
    let clock = 0, samples = 0;

    // Keep the clock integral in seconds so phase boundaries remain exact
    // at slider positions such as 1.4, 2.8, and 4.2.
    function append(step, rawStart, rawEnd, record, tightening) {
      const start = clock / seconds;
      clock += tightening ? settling : seconds;
      phases.push({ start, end: clock / seconds, rawStart, rawEnd, step, tightening });
      records.push(record);
    }

    function appendMap(i) {
      const record = { source };
      starts.push(clock / seconds);
      append(steps[i], i, i + 1, record, false);
      return record;
    }

    function prepare(i, record) {
      const end = i + 1, step = steps[i];
      if (step.index < undone || (onlyEnd && end < plan.duration)) return;
      // Bound synchronous layout work for long words and dense diagrams.
      // A skipped layout never changes the source of subsequent maps.
      if (samples >= 180000 || features.length > D.limits.features || moves.length > D.limits.moves) {
        record.limited = true;
        return;
      }
      try {
        initial ??= plan.frame(0).lines;
        // A successful slide gives a new input for the remaining maps.
        // Replaying the original prefix beside it can exhaust the raw
        // trace budget even when this representative is still small.
        const mapped = mapFrame(source,end);
        const raw = source===original || (long && step.index>=2) ? mapped : plan.frame(end);
        if ((!long || source===original) && unchanged(raw.lines, initial)) {
          // A move and its inverse must return to the exact starting path.
          // Undoing a rearranged path may create different seam hits. Play
          // the cancelling prefix as mapped to avoid a jump back to them.
          if (source !== original) {
            source = original;
            clock = 0;
            for (const list of [phases, records, starts, completed]) list.length = 0;
            for (let j = 0; j < end; j++) appendMap(j);
          }
          return;
        }
        const n = size(mapped.lines);
        samples += n + (mapped === raw ? 0 : size(raw.lines));
        const checkedComparison=target=>{
          if(!target.changed || D.validate(kind,target.lines,features)) return;
          const coords=l=>JSON.stringify(D.coordinates(features,l,kind));
          if(coords(target.lines)===coords(raw.lines)) return target.lines;
        };
        if (n > 72000 || n * features.length > 360000) {
          record.limited = true;
          // A bounded, final-only comparison still works beyond the
          // sweep budget. Never feed this unanimated layout into a map.
          if(end===plan.duration && n<=260000 && kind==="arc" && features.length===3 &&
              features.every(f=>f.type==="puncture")) {
            const target=T.arrange(features,mapped.lines,kind);
            const lines=checkedComparison(target);
            if(lines) {
              record.spaced={lines,shorter:1-target.after/target.before,labels:{...labels},patch:null};
              record.endpoint=mapped;
            }
          }
          return;
        }
        // Appending/editing a suffix commonly leaves every early map intact.
        // Only reuse a slide if every mapped vertex and the diagram match.
        const old=slides?.get(step.index);
        let lines, interpolate, spaced;
        if(old && old.layoutKey===layoutKey && unchanged(mapped.lines, old.input)) {
          ({lines,interpolate,spaced}=old);
        } else {
          const target = T.arrange(features, mapped.lines, kind);
          lines=target.lines;
          interpolate=target.changed && Morph.plan(features,mapped.lines,lines,kind);
          // A checked representative can be useful even when the sweep
          // between the two drawings cannot be certified. Make it available
          // only for static inspection, never as the input to a later map.
          if(!interpolate) spaced=checkedComparison(target);
          if (!interpolate && long) {
            const local=Morph.shorten(features,mapped.lines,kind);
            if (local && T.length(local.lines)<target.before-1e-5 && D.simple(local.lines))
              ({lines,interpolate}=local);
          }
          if (!target.changed && !interpolate) {
            if(long && n>8000) record.rejected=true;
            return;
          }
        }
        if(spaced && (!interpolate || T.length(spaced)<T.length(lines)-1e-5)) {
          // Without the moving chart we need the permutation *after*
          // the exchange. The mapped frame can still be using its rotation.
          record.spaced={lines:spaced,shorter:saving(T.length(mapped.lines),spaced),labels:{...labels},patch:null};
        }
        record.rejected = true;
        if (!interpolate) return;
        const a = D.coordinates(features, raw.lines, kind);
        const b = D.coordinates(features, lines, kind);
        if (JSON.stringify(a) !== JSON.stringify(b)) return;
        const fixed = { ...labels };
        let next;
        if (end < plan.duration) {
          const engine = D.compile(features, moves.slice(step.index + 1), { kind, pieces: lines });
          next = { engine, offset: end, labels: fixed };
        }
        record.rejected = false;
        slides?.set(step.index,{layoutKey,input:mapped.lines,lines,interpolate,spaced});
        record.transition = { mapped, target: lines, interpolate, fixed, baseline: T.length(raw.lines) };
        append(step, end, end, record, true);
        if (next) source = next;
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        if (!record.rejected) {
          record.limited = true;
          // Retrying the same over-budget prefix on each later generator
          // can make an otherwise usable raw plan very slow to open.
          samples = Infinity;
        }
      }
    }

    for (const [i, step] of steps.entries()) {
      const record = appendMap(i);
      if (step.type === "U") {
        const [a, b] = step.pair;
        [labels[a], labels[b]] = [labels[b], labels[a]];
      }
      // Both halves of Y have the same generator index.
      if (step.index !== steps[i + 1]?.index) {
        completed[i + 1] = record;
        prepare(i, record);
      }
    }
    const duration = clock / seconds;
    const locate = t => phases.findLastIndex(p => p.start <= t);

    function toRaw(t = duration) {
      t = clamp(t, duration);
      if (t === duration) return plan.duration;
      const phase = phases[locate(t)];
      return phase.tightening ? phase.rawStart : phase.rawStart + (t - phase.start);
    }
    function fromRaw(t = plan.duration, settled = true) {
      t = clamp(t, plan.duration);
      const i = Math.floor(t);
      if (!settled && i === t && i) return Math.round((starts[i - 1] + 1) * seconds) / seconds;
      return i === plan.duration ? duration : starts[i] + (t - i);
    }
    function frame(t = duration, options) {
      t = clamp(t, duration);
      const index = locate(t), phase = phases[index], record = records[index];
      const rawTime = toRaw(t), final = t === duration;
      const progress = final ? 1 : (t - phase.start) / (phase.end - phase.start);
      const tightening = !!phase?.tightening && !final;
      const step = final ? null : phase.step;
      const at = completed[rawTime];
      const status = { rawTime, progress, tightening, step, rejected: !!at?.rejected, limited: !!at?.limited };
      if(at?.spaced && !tightening) status.spaced=at.spaced;
      if (phase?.tightening) {
        const { mapped, target, interpolate, fixed, baseline } = record.transition;
        const lines = final ? target : interpolate(progress * progress * (3 - 2 * progress));
        // A new support must not appear until the next map starts.
        const still = final ? mapped : { ...mapped, patch: null, labels: fixed };
        return { ...still, ...status, lines, tidy: true, shorter: saving(baseline, lines) };
      }
      const mapped = final && record?.endpoint ? record.endpoint :
        record ? mapFrame(record.source, rawTime, options) : plan.frame(0);
      if (at?.transition) {
        // At the exact boundary retain the settled vertices. Subsequent
        // frames subdivide these same segments in the next map's chart.
        const { target, baseline } = at.transition;
        return { ...mapped, ...status, lines: target, tidy: true, shorter: saving(baseline, target) };
      }
      return { ...mapped, ...status, shorter: 0 };
    }
    return { duration, starts, phases, toRaw, fromRaw, frame };
  }

  function create(plan, features, moves, kind, { onlyEnd = false, slides } = {}) {
    const fs = features.map(f => ({ ...f }));
    const word = moves.map(m => ({ op: m.op, pair: m.pair.slice() }));
    let schedule;
    const get = () => schedule ??= build(plan, fs, word, kind, onlyEnd, slides);
    return {
      raw: plan,
      get duration() { return get().duration; },
      get starts() { return get().starts; },
      get phases() { return get().phases; },
      toRaw: t => get().toRaw(t),
      fromRaw: (t, settled = true) => get().fromRaw(t, settled),
      frame: (t, options) => get().frame(t, options)
    };
  }

  const Timeline = { create, seconds };
  if (typeof module !== "undefined") module.exports = Timeline;
  else globalThis.Timeline = Timeline;
})();
