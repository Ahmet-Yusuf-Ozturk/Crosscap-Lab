const test = require("node:test");
const assert = require("node:assert/strict");
const Disk = require("./disk.js");
const { classify, example } = require("./threebraid.js");

const { features } = example();
const left = (op = "H") => ({ op, pair: ["p1", "p2"] });
const right = (op = "H") => ({ op, pair: ["p2", "p3"] });
const word = (...moves) => classify(features, moves);

test("the example is a portable project whose separating arc moves at both steps", () => {
  const data = Disk.readProject(JSON.stringify(example()));
  assert.deepEqual(data, example());
  assert.deepEqual(data.features.map(p => [p.x, p.y]), [[-0.62, 0], [0, 0], [0.62, 0]]);
  assert.deepEqual(data.moves, [left(), right("H-")]);
  const plan = Disk.compile(data.features, data.moves, data.path);
  assert.equal(plan.duration, 2);
  assert.equal(data.path.kind, "arc");
  for (let t = 0; t <= 2; t++) {
    const { lines } = plan.frame(t);
    assert.deepEqual(Disk.coordinates(data.features, lines, "arc"), [0, 1, 2].map(i => Number(t === i)));
  }
  assert.deepEqual(classify(data.features, data.moves), {
    type: "Pseudo-Anosov", matrix: [[1, 1], [1, 2]], trace: 3, stretch: (3 + Math.sqrt(5)) / 2
  });
});

test("the left and right generators satisfy the braid relation and use playback order", () => {
  assert.deepEqual(word(left()).matrix, [[1, 1], [0, 1]]);
  assert.deepEqual(word(right()).matrix, [[1, 0], [-1, 1]]);
  assert.deepEqual(word(left(), right(), left()), word(right(), left(), right()));
  assert.deepEqual(word(right("H-"), left()).matrix, [[2, 1], [1, 1]]);
  assert.deepEqual(word(left(), right(), right("H-"), left("H-")), word());
  for (const generator of [left, right]) {
    for (const sign of ["", "-"]) {
      const half = generator("H" + sign);
      assert.deepEqual(word(generator("D" + sign)), word(half, half));
    }
  }
});

test("periodic braids include both scalar lifts and both nontrivial elliptic orders", () => {
  const central = [left(), right(), left(), right(), left(), right()];
  assert.deepEqual(word(), { type: "Periodic", matrix: [[1, 0], [0, 1]], trace: 2, stretch: null });
  assert.deepEqual(word(...central), { type: "Periodic", matrix: [[-1, 0], [0, -1]], trace: -2, stretch: null });
  assert.deepEqual(word(...central, ...central), word());
  assert.equal(word(left(), right()).type, "Periodic");
  assert.equal(word(left(), right(), left()).type, "Periodic");
  const negative = word(...central, left(), right("H-"));
  assert.equal(negative.trace, -3);
  assert.equal(negative.type, "Pseudo-Anosov");
  assert.equal(negative.stretch, word(left(), right("H-")).stretch);
});

test("a noncentral trace of either sign with magnitude two is reducible", () => {
  assert.equal(word(left()).type, "Reducible");
  assert.deepEqual(word(left("D"), right("D")), {
    type: "Reducible", matrix: [[1, 2], [-2, -3]], trace: -2, stretch: null
  });
  const negative = word(left("D"), left(), right("D"));
  assert.equal(negative.trace, -4);
  assert.equal(negative.stretch, 2 + Math.sqrt(3));
});

test("fixed geometric slots ignore array order, pair order, names and common height", () => {
  const ids = ["p40", "p3", "p9"];
  const shifted = Object.freeze(features.map((p, i) => ({ ...p, y: 0.1, id: ids[i] })).reverse());
  const moves = [{ op: "H", pair: ["p3", "p40"] }, { op: "H-", pair: ["p9", "p3"] }];
  assert.deepEqual(classify(shifted, moves), word(left(), right("H-")));
});

test("unsupported surfaces, generators, missing targets and nonadjacent pairs have no classification", () => {
  const [a, b, c] = features;
  for (const list of [[], [a, b], [...features, ...Disk.base()], [a, b, { ...c, y: 0.01 }],
    [a, b, { ...c, type: "boundary", r: 0.1 }], [a, b, { ...c, x: 0 }], [a, b, { ...c, id: a.id }]]) {
    assert.equal(classify(list, []), null);
  }
  for (const move of [null, left("Y"), right("T"), left("U"), right("D+"), { op: "H" },
    { op: "D", pair: ["p1", "p3"] }, { op: "H-", pair: ["p2", "p2"] },
    { op: "H", pair: ["p1", "p4"] }, { op: "H", pair: ["p1", "p2", "p3"] }]) {
    assert.equal(word(left(), move), null);
  }
});
