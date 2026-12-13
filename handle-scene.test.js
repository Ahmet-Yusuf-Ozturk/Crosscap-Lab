const test = require("node:test");
const assert = require("node:assert/strict");
const { diskSVG, data, handleNames } = require("./scene.js");
const { point, series, TAU } = require("./engine.js");
const { presets } = require("./paths.js");
const Disk = require("./disk.js");

const features = [
  { id: "h1", type: "handle", mate: "h2", x: -0.18, y: 0, r: 0.09 },
  { id: "h2", type: "handle", mate: "h1", x: 0.18, y: 0, r: 0.09 }
];
const still = { features, lines: [] };
const arrows = svg => [...svg.matchAll(/<path d="([^"]+)" [^>]*marker-end="url\(#handleHead\)"/g)]
  .map(m => m[1].slice(1).split("L").map(s => s.split(" ").map(Number)));
const count = (s, pattern) => (s.match(pattern) || []).length;

test("imported projects number handles in feature order even with gaps in IDs", () => {
  const [a, b] = features;
  const all = [{ ...b, id: "h42", mate: "h9", y: 0.48 }, b, a,
    { ...a, id: "h9", mate: "h42", y: 0.48 }];
  assert.deepEqual(handleNames(all), { h42: "h₁⁺", h9: "h₁⁻", h2: "h₂⁺", h1: "h₂⁻" });
  const svg = diskSVG({ features: all, lines: presets(features).arc[0].pieces }, { kind: "arc" });
  assert.match(svg, />h₁⁺<.*>h₂⁺<.*>h₂⁻<.*>h₁⁻</);
  assert.equal(count(svg, />1<\/text>/g), 2);
});

test("handle rims have one shared label and opposite arrows, distinct from holes and crosscaps", () => {
  const second = [
    { ...features[0], id: "h3", mate: "h4", y: 0.51 },
    { ...features[1], id: "h4", mate: "h3", y: 0.51 }
  ];
  const out = diskSVG({ features: [...features, ...second], lines: [] });
  for (const label of ["h₁⁺", "h₁⁻", "h₂⁺", "h₂⁻"]) assert.ok(out.includes(">" + label + "</text>"));
  assert.equal(count(out, /fill="url\(#handleWell\)"/g), 4);
  assert.doesNotMatch(out, /fill="url\(#inner\)"|clip-path="url\(#perforated\)"|Infinity|NaN|undefined/);
  for (const m of out.matchAll(/url\(#(.*?)\)/g)) assert.ok(out.includes('id="' + m[1] + '"'));
  const paths = arrows(out);
  assert.equal(paths.length, 8);
  // The two upper arrows must run in opposite horizontal directions.
  const top = paths.slice(0, 4).filter(line => line[0][1] < 0);
  assert.deepEqual(top.map(line => Math.sign(line.at(-1)[0] - line[0][0])), [-1, 1]);
  const editing = diskSVG(still, { editing: true, labels: false, highlight: ["h2"] });
  assert.match(editing, /stroke="#c85b15"/);
  assert.match(editing, />h₁⁺<.*>h₁⁻</);
});

test("reflected crossings on arcs and closed longitudes receive matching badges", () => {
  const paths = presets(features);
  for (const [kind, path] of [["arc", paths.arc[0]], ["curve", paths.curve.find(c => c.name.startsWith("Longitude"))]]) {
    const frame = { features, lines: path.pieces };
    const diagram = diskSVG(frame, { kind });
    assert.equal(count(diagram, />1<\/text>/g), 2);
    const reversed = path.pieces.map(line => line.slice().reverse()).reverse();
    assert.equal(count(diskSVG({ features, lines: reversed }, { kind }), />1<\/text>/g), 2);
    assert.doesNotMatch(diskSVG(frame, { kind, labels: false }), /<text/);
  }
  const unmatched = [[point(-0.18, 0.09), point(-0.18, 0.3), point(0.18, 0.3), point(0.18, 0.09)]];
  assert.doesNotMatch(diskSVG({ features, lines: unmatched }, { kind: "curve" }), />1<\/text>/);
});

test("handle twist guides follow the chart, reversing the slip arrow and keeping both rims fixed", () => {
  const circle = series(80, t => point(-0.18 + 0.13 * Math.cos(TAU * t), 0.13 * Math.sin(TAU * t)));
  const segment = series(80, t => point(0.3 * (2 * t - 1), 0.2));
  const support = [[point(-0.4, 0.2), point(0, 0.4), point(0.4, 0.2), point(0, 0.1)]];
  for (const [type, guide] of [["A", [circle]], ["B", [segment]]]) {
    const patch = { pair: ["h1", "h2"], guide, support, standard: false };
    const frame = { ...still, patch, state: { angle: 1.4, cut: true }, step: { type, sign: 1 } };
    const out = diskSVG(frame, { support: true });
    assert.ok(out.includes('d="' + data(guide) + '"'));
    assert.ok(out.includes('d="' + data(support) + 'Z"'));
    assert.doesNotMatch(out, /NaN|Infinity|undefined|url\(#head\)/);
    const forward = arrows(out);
    assert.deepEqual(forward.slice(0, 4), arrows(diskSVG(still)));
    const inverse = arrows(diskSVG({ ...frame, step: { type, sign: -1 } }));
    assert.equal(forward.length, 5);
    assert.deepEqual(forward[4], inverse[4].reverse());
    assert.equal(arrows(diskSVG(frame, { editing: true })).length, 4);
  }
});

test("tidy mode keeps all supplied vertices and uses narrower ink and halo", () => {
  const frame = { features: [], lines: [series(500, t => point(2 * t - 1, 0))] };
  const out = diskSVG(frame, { tidy: true, mesh: false, kind: "arc" });
  const path = out.match(/<path d="([^"]+)" [^>]*stroke="#ed5028" stroke-width="4.8"/)[1];
  assert.equal(count(path, /L/g), 500);
  assert.match(out, /stroke="#fffdf7" stroke-width="7.5"/);
  const normal = diskSVG(frame, { mesh: false, kind: "arc" });
  assert.match(normal, /d="M-500 0L500 0" [^>]*stroke="#ed5028" stroke-width="6.2"/);
});

test("the compiled handle motion renders guides, support and both endpoints throughout playback", () => {
  const objects = Disk.addHandle([], 0, 0.12, 0.105, 0.55);
  const moves = ["A", "B-"].map(op => ({ op, pair: ["h1", "h2"] }));
  const run = Disk.compile(objects, moves, { kind: "arc", ...presets(objects).arc[0] });
  for (const t of [0, 0.5, 1.5, 2]) {
    const frame = run.frame(t);
    const out = diskSVG(frame, { kind: "arc", support: true });
    assert.doesNotMatch(out, /NaN|Infinity|undefined/);
    assert.match(out, />h₁⁺<.*>h₁⁻<.*>p<.*>q</);
    assert.match(out, /stroke="#246399"/);
    if (frame.step) assert.ok(out.includes('d="' + data(frame.patch.guide) + '"'));
    const numbers = [...out.matchAll(/>(\d+)<\/text>/g)].map(m => m[1]);
    assert.equal(numbers.length, 2 * new Set(numbers).size);
  }
});
