const test = require("node:test");
const assert = require("node:assert/strict");
const { svg, project, unproject, diskSVG, renderDisk, data } = require("./scene.js");
const { distance, point, presets, centers, r, frame } = require("./engine.js");

test("dense braid drawings keep all three puncture labels above the strands",()=>{
  const {features,moves,path}=require("./threebraid.js").example();
  const final=require("./disk.js").compile(features,moves,path).frame();
  const diagram=diskSVG(final,{kind:"arc",inkScale:.25});
  const stroke=diagram.indexOf('stroke="#ed5028"');
  assert.ok(stroke>0);
  for(const label of ["p₁","p₂","p₃"]) {
    assert.ok(diagram.indexOf(">"+label+"<")>stroke);
    assert.equal(diagram.split(">"+label+"<").length,2);
  }
});

test("the drawing projection round-trips points, including near the outer rim", () => {
  for (let i = 0; i <= 32; i++) {
    const radius = i / 32;
    for (let j = 0; j < 100; j++) {
      const u = Math.PI * j / 50;
      const p = point(radius * Math.cos(u), radius * Math.sin(u));
      assert.ok(distance(p, unproject(project(p))) < 1e-8);
    }
  }
});

test("standalone SVGs have finite geometry, escaped titles and local definitions", () => {
  for (const t of [0, 0.45, 1.2, 2]) {
    const diagram = svg(presets.arc[0].pieces, "arc", ["Y"], t, { title: "Y <U & T>" });
    assert.match(diagram, /^<svg .*<title>Y &lt;U &amp; T&gt;<\/title>/);
    assert.match(diagram, /<\/svg>$/);
    assert.doesNotMatch(diagram, /NaN|undefined|Infinity|<script|<image/);
    for (const ref of diagram.matchAll(/url\(#(.*?)\)/g)) {
      assert.ok(diagram.includes('id="' + ref[1] + '"'));
    }
    assert.match(diagram, /#ed5028/);
    assert.equal(diagram.includes(">α<"), t < 1);
  }
  const plain = svg(presets.curve[1].pieces, "curve", ["U"], Infinity,
    { mesh: false, labels: false, original: false });
  assert.doesNotMatch(plain, /<text|stroke-dasharray/);
});

const base = centers.map((x, i) => ({ id: "c" + (i + 1), type: "crosscap", x, y: 0, r }));
const features = [
  ...base,
  { id: "b1", type: "boundary", x: 0, y: 0.5, r: 0.1 },
  { id: "p12", type: "puncture", x: 0, y: -0.62, r: 0 }
];
const arc = [[point(0, 0.4), point(0, 0), point(0, -0.62)]];
const still = { features, lines: arc, patch: null, state: frame([]) };

test("custom disks distinguish open boundaries, antipodal rims and punctures", () => {
  const out = diskSVG(still, { kind: "arc", title: "A & B" });
  assert.match(out, /<title>A &amp; B<\/title>/);
  assert.match(out, /clip-path="url\(#perforated\)"/);
  assert.match(out, /clip-rule="evenodd" d="[^"]+ZM[^"]+Z"/);
  assert.equal(out.match(/fill="url\(#inner\)"/g).length, 2);
  assert.equal(out.match(/fill="#173e3c"/g).length, 2); // dot + ink center of the endpoint ring
  for (const text of ["c₁", "c₂", "b₁", "p₁₂", "p", "q"]) {
    assert.ok(out.includes(">" + text + "</text>"), text);
  }
  assert.doesNotMatch(out, /NaN|Infinity|undefined/);
  const bare = diskSVG({ features: [], lines: [] });
  assert.doesNotMatch(bare, /<text|#ed5028|NaN|Infinity|undefined/);
  const noInk = diskSVG(still, { drawing: true, kind: "arc", labels: false, ghost: data(arc) });
  assert.doesNotMatch(noInk, /<text|#ed5028|stroke-dasharray/);
});

test("dense rendering preserves separate pieces, endpoints, and reversals", () => {
  const forward = Array.from({ length: 5000 }, (_, i) => point(i / 10000, 0));
  const line = [...forward, point(0.5, 0), ...forward.slice().reverse()];
  const path = data([line, [point(0, 0.5), point(0, 0)]]);
  assert.match(path, /^M0 0L250 0L0 0M0 -[0-9.]+L0 0$/);
  assert.equal(line.length, 10001);
});

test("editing restores stationary labels, shows selection, and preserves the default grid", () => {
  const selected = {
    features: base, labels: { c1: "c3", c2: "c4" }, lines: [],
    patch: { pair: ["c1", "c2"], toWorld: p => p, standard: true },
    step: { type: "T", sign: 1 }, state: frame(["T"], 0.4)
  };
  const edit = diskSVG(selected, { editing: true, labels: false, highlight: ["c2"] });
  assert.match(edit, />c₁<.*>c₂</);
  assert.match(edit, /stroke="#c85b15"/);
  assert.doesNotMatch(edit, />c₃<|>α</);
  const play = diskSVG(selected);
  assert.match(play, />c₃<.*>c₄<.*>α</);
  const grid = s => s.match(/opacity="\.37" d="([^"]*)"/)[1];
  assert.equal(grid(edit), grid(play));
  assert.notEqual(grid(edit), grid(diskSVG(still)));
});

test("chart rotation transports circles and puncture pairs, including the inherited labels", () => {
  const toWorld = p => point(0.2 + 0.5 * p.x, p.y * 0.5);
  const other = { id: "p3", type: "puncture", x: -0.6, y: 0, r: 0 };
  const state = frame(["U", "U", "U"], 2.5);
  const opts = { mesh: false };
  for (const type of ["crosscap", "puncture"]) {
    const pair = type === "crosscap" ? ["c1", "c2"] : ["p1", "p2"];
    const objects = centers.map((x, i) => ({
      id: pair[i], type, ...toWorld(point(x, 0)), r: type === "crosscap" ? r / 2 : 0
    }));
    const out = diskSVG({
      features: [...objects, other], lines: [], state, step: { type: "U", sign: 1 },
      patch: { pair, toWorld, standard: false }, labels: { [pair[0]]: pair[1], [pair[1]]: pair[0] }
    }, opts);
    const y = Math.round(project(toWorld(point(0, centers[0]))).y * 10) / 10;
    assert.ok(out.includes('<ellipse cx="100" cy="' + y + '"'));
    assert.ok(out.includes('<ellipse cx="100" cy="' + -y + '"'));
    assert.ok(out.includes('<ellipse cx="-300" cy="0"'));
    assert.match(out, />[cp]₂<.*>[cp]₁<.*>p₃</);
    assert.equal(out.match(/stroke-dasharray="9 10"/g).length, 2);
    assert.doesNotMatch(out, /undefined|NaN|Infinity/);
  }
});

test("live layers clear stale cutouts, references, and path ink", () => {
  const elements = new Map();
  const previous = global.document;
  global.document = { getElementById(id) {
    if (!elements.has(id)) elements.set(id, {
      innerHTML: "", setAttribute(name, value) { this[name] = value; }
    });
    return elements.get(id);
  } };
  try {
    renderDisk(still, { kind: "arc", ghost: "M0 0L1 1" });
    assert.equal(elements.get("sheet")["clip-path"], "url(#perforated)");
    assert.match(elements.get("reference").innerHTML, /stroke-dasharray/);
    assert.match(elements.get("ink").innerHTML, />q</);
    renderDisk({ features: [], lines: [] }, { mesh: false });
    assert.equal(elements.get("sheet")["clip-path"], "none");
    assert.equal(elements.get("net").d, "");
    for (const id of ["holes", "ink", "reference"]) assert.equal(elements.get(id).innerHTML, "");
  } finally {
    if (previous === undefined) delete global.document;
    else global.document = previous;
  }
});
