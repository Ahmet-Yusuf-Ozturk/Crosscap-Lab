const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const sdk = require("./crosscap-sdk.js");
const D = require("./disk.js");
const example = fs.readFileSync(require.resolve("./mixed-example.json"), "utf8");

test("the offline icon uses the same SVG bytes for LF and CRLF checkouts", () => {
  const html = fs.readFileSync(require.resolve("./Crosscap-Lab.html"), "utf8");
  const svg = fs.readFileSync(require.resolve("./knot.svg"), "utf8").replace(/\r\n?/g, "\n");
  const icons = [...html.matchAll(/data:image\/svg\+xml;base64,([\w+/=]+)/g)];
  assert.equal(icons.length, 2);
  for (const [,icon] of icons) assert.equal(Buffer.from(icon,"base64").toString("utf8"), svg);
});

test("the portable SDK reduces the lantern and caps a handled surface", () => {
  const {features, moves} = sdk.words.example();
  const result = sdk.reduce(features, moves);
  assert.deepEqual(result.moves, []);
  assert.ok(result.rules.includes("Lantern relation"));
  const torus = sdk.addHandle([],0,0,.14,.78);
  assert.equal(sdk.geometry3d.build(torus).boundaries.length, 1);
  assert.equal(sdk.geometry3d.build(torus,{closed:true}).boundaries.length, 0);
});

test("portable SDK runs without a DOM in CommonJS and as one browser script", () => {
  assert.deepEqual(sdk.example(), JSON.parse(example));
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(require.resolve("./crosscap-sdk.js"), "utf8"), sandbox);
  assert.deepEqual(Object.keys(sandbox), ["CrosscapLab"]);
  for (const lib of [sdk, sandbox.CrosscapLab]) {
    const {features, moves, path} = lib.readProject(example);
    const plan = lib.compile(features, moves, path);
    assert.equal(plan.duration, 3);
    assert.deepEqual(Array.from(plan.coordinates), [1, 2, 2, 0, 0, 1]);
    assert.deepEqual(Array.from(lib.coordinates(features, plan.frame().lines, path.kind)), [3, 2, 2, 0, 1, 0]);
    const svg = lib.svg(plan.frame(0.5), {kind: path.kind, support: true});
    assert.match(svg, /#246399/);
    assert.match(svg, />α</);
    assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
    const simple = lib.add(lib.base(), "puncture", 0, 0.7);
    assert.ok(lib.presets(simple).arc.length > 1);
    const {pieces} = lib.next("arc", [], {x: 0, y: 0.7}, simple);
    assert.equal(lib.next("arc", pieces, {x:0, y:1}, simple).done, true);
    const torus=lib.addHandle([],0,0,.14,.78);
    const twist=[{op:"A",pair:["h1","h2"]}];
    const through=lib.compile(torus,twist,{kind:"arc",...lib.presets(torus).arc[0]});
    const final=lib.tighten.view(through,torus,twist,"arc")();
    assert.ok(final.shorter>0);
    assert.equal(lib.validate("arc",final.lines,torus),"");
    assert.match(lib.svg(final,{kind:"arc",labels:true,tidy:true}),/h₁⁺/);
  }
});

test("file validation catches malformed projects before applying the layout", () => {
  for (const mutate of [
    p => p.moves[0].op = ["Y"], p => p.moves[0].op = "X",
    p => p.features[0].id = ["c1"], p => p.features[0].type = ["crosscap"],
    p => p.features[0].id = "c1<", p => p.features[0].r = -0.1,
    p => p.time = 4, p => p.version = 2, p => p.path.kind = "circle",
    p => p.moves = Array(13).fill(p.moves[0]), p => p.moves[1].pair[0] = "b1"
  ]) {
    const project = JSON.parse(example);
    mutate(project);
    assert.throws(() => D.readProject(JSON.stringify(project)));
  }
});

test("plans keep their original moves even when the editor changes targets", () => {
  const {features, moves, path} = D.readProject(example);
  const plan = D.compile(features, moves, path);
  moves[0].pair.reverse();
  moves[1].op = "Y";
  assert.deepEqual(plan.steps[0].pair, ["c1", "c3"]);
  assert.deepEqual(D.coordinates(features, plan.frame().lines, "arc"), [3, 2, 2, 0, 1, 0]);
});
