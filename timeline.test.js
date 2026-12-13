const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("./disk.js");
const T = require("./tighten.js");
const Timeline = require("./timeline.js");
const { example } = require("./threebraid.js");
const { distance, point } = require("./engine.js");

function screenshot() {
  const data = example();
  data.moves[1].op = "D-";
  return data;
}
function demo(features, ops) {
  const pair = features.map(f => f.id);
  const path = { kind: "arc", ...D.presets(features).arc[0] };
  return { features, moves: ops.map(op => ({ op, pair })), path };
}
function timeline({ features, moves, path }, options) {
  const plan = D.compile(features, moves, path);
  return Timeline.create(plan, features, moves, path.kind, options);
}
const near = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) < eps, x + " differs from " + y);

test("H₁₂ then D₂₃ inverse leaves five seconds per map and two per shortening", () => {
  const { features, moves, path } = screenshot();
  const view = timeline({ features, moves, path });
  const { raw } = view;
  const original = raw.frame().lines;
  assert.deepEqual(view.starts, [0, 1.4]);
  assert.equal(view.duration * Timeline.seconds, 14);
  assert.deepEqual(view.phases.map(p => [p.start, p.end, p.rawStart, p.rawEnd, p.tightening]), [
    [0, 1, 0, 1, false], [1, 1.4, 1, 1, true],
    [1.4, 2.4, 1, 2, false], [2.4, 2.8, 2, 2, true]
  ]);
  for (const [i, phase] of view.phases.entries()) {
    const frame = view.frame((phase.start + phase.end) / 2);
    assert.equal(frame.step, raw.steps[Math.floor(i / 2)]);
    assert.equal(frame.tightening, phase.tightening);
    near(frame.progress, 0.5);
    if (frame.tightening) {
      assert.equal(frame.patch, null);
      assert.equal(frame.state.cut, false);
      assert.equal(frame.labels.p1, "p2");
      assert.equal(frame.labels.p2, "p1");
      assert.equal(D.validate("arc", frame.lines, features), "");
      assert.notDeepEqual(frame.lines, view.frame(phase.start).lines);
      assert.notDeepEqual(frame.lines, view.frame(phase.end).lines);
    }
  }
  assert.deepEqual(view.frame(0).lines, raw.frame(0).lines);
  assert.deepEqual(view.frame(1).lines, raw.frame(1).lines);
  const first = T.arrange(features, raw.frame(1).lines, "arc");
  assert.deepEqual(view.frame(1.4).lines, first.lines);
  const next = D.compile(features, moves.slice(1), { kind: "arc", pieces: first.lines });
  for (const t of [1.6, 1.9, 2.3, 2.4]) {
    const current = view.frame(t);
    const reference = next.frame(view.toRaw(t) - 1);
    assert.deepEqual(current.lines, reference.lines);
    assert.equal(current.state.cut, reference.state.cut);
    assert.equal(current.labels.p1, "p2");
  }
  const last = view.frame();
  assert.equal(last.step, null);
  assert.equal(last.tightening, false);
  assert.deepEqual(last.lines, T.arrange(features, original, path.kind).lines);
  assert.ok(last.shorter > 0.38);
  near(last.shorter, 1 - T.length(last.lines) / T.length(original));
  assert.deepEqual(raw.frame().lines, original);
  assert.deepEqual(view.frame(1).lines, raw.frame(1).lines);
});

// Reparameterize by planar length, skipping gaps from projecting seams and
// cut lips. The two sides of a transition may use different vertex counts.
function landmarks(lines) {
  const total = T.length(lines);
  const points = [];
  let s = 0;
  for (const line of lines) for (let j = 1; j < line.length; j++) {
    const a = line[j - 1], b = line[j], d = distance(a, b);
    while (points.length < 20 && s + d > (points.length + 0.5) / 20 * total) {
      const t = ((points.length + 0.5) / 20 * total - s) / d;
      points.push(point(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y)));
    }
    s += d;
  }
  return points;
}

test("mapped geometry and tightened input meet continuously, in either seek direction", () => {
  for (const data of [screenshot(), demo(D.base(), ["U"]), demo(D.addHandle([], 0, 0, 0.14, 0.78), ["A"])]) {
    const view = timeline(data);
    const phases = view.phases.filter(p => p.tightening);
    assert.equal(phases.length, data.moves.length);
    for (const { start, end } of phases) {
      for (const t of [end, start]) {
        const a = landmarks(view.frame(t + 0.00001).lines);
        const b = landmarks(view.frame(t - 0.00001).lines);
        assert.equal(a.length, 20);
        for (let i = 0; i < 20; i++) near(distance(a[i], b[i]), 0, 0.0001);
      }
    }
  }
});

test("onlyEnd follows the original map for the full word and appends a single transition", () => {
  const data = screenshot();
  const view = timeline(data, { onlyEnd: true });
  assert.equal(view.duration, 2.4);
  assert.deepEqual(view.starts, [0, 1]);
  for (const t of [0, 0.5, 1, 1.25, 1.9, 2]) {
    assert.deepEqual(view.frame(t).lines, view.raw.frame(t).lines);
  }
  assert.equal(view.toRaw(2.2), 2);
  assert.equal(view.fromRaw(2, false), 2);
  assert.equal(view.fromRaw(2), 2.4);
  assert.deepEqual(view.frame().lines, T.arrange(data.features, view.raw.frame().lines, "arc").lines);
});

test("the two halves of a slide stay together and clock conversion handles both sides of a hold", () => {
  const view = timeline(demo(D.base(), ["Y"]));
  assert.deepEqual(view.starts, [0, 1]);
  assert.equal(view.duration, 2.4);
  assert.equal(view.frame(1).step, view.raw.steps[1]);
  assert.equal(view.frame(1).tightening, false);
  for (let t = 0; t <= 2; t += 0.125) near(view.toRaw(view.fromRaw(t)), t);
  for (const t of [2, 2.1, 2.4, Infinity]) assert.equal(view.toRaw(t), 2);
  assert.equal(view.fromRaw(2, false), 2);
  assert.equal(view.fromRaw(Infinity), 2.4);
  assert.equal(view.fromRaw(-Infinity), 0);
  assert.throws(() => view.frame(NaN), RangeError);
  assert.throws(() => view.toRaw("2"), RangeError);
});

test("empty words and cancelling prefixes retain the exact source without pauses", () => {
  const long = [...Array(6).fill("Y"), ...Array(6).fill("Y-")];
  for (const ops of [[], ["U", "U-"], ["Y-", "Y"], long]) {
    const view = timeline(demo(D.base(), ops));
    assert.equal(view.duration, view.raw.duration);
    assert.deepEqual(view.frame().lines, view.raw.frame(0).lines);
    assert.equal(view.frame().shorter, 0);
    assert.equal(view.frame().rejected, false);
    assert.equal(view.frame().step, null);
    assert.equal(view.toRaw(view.duration), view.duration);
  }
  const resumed = timeline(demo(D.base(), ["U", "U-", "Y"]));
  assert.equal(resumed.duration, 4.4);
  assert.deepEqual(resumed.frame(2).lines, resumed.raw.frame(0).lines);
});

test("an unchanged raw image also suppresses intermediate layouts without an explicit inverse pair", () => {
  const data = example();
  data.moves = ["H", "H", "D-"].map(op => ({ op, pair: ["p1", "p2"] }));
  const view = timeline(data);
  assert.equal(view.duration, 3);
  assert.deepEqual(view.starts, [0, 1, 2]);
  assert.deepEqual(view.frame().lines, view.raw.frame(0).lines);
  assert.deepEqual(view.frame(1).lines, view.raw.frame(1).lines);
});

test("an unsafe morph keeps the map and signals rejection at its completion", t => {
  const Morph = require("./morph.js");
  t.mock.method(Morph, "plan", () => null);
  const view = timeline(demo(D.base(), ["U"]));
  assert.equal(view.duration, 1);
  assert.equal(view.frame(0.9).rejected, false);
  assert.equal(view.frame().rejected, true);
  assert.deepEqual(view.frame().lines, view.raw.frame().lines);
});
