const test = require("node:test");
const assert = require("node:assert/strict");
const { sample } = require("./physics.js");

test("the surface starts at rest and lands exactly on the chosen shear", () => {
  for (let i = 0; i <= 101; i++) {
    const d = i / 101;
    assert.equal(sample(0, d), 0);
    assert.equal(sample(1, d), 1 - d);
    assert.equal(sample(d, 1), 0);
    assert.ok(Math.abs(sample(d, 0) - d * d * (3 - 2 * d)) < 0.00002);
  }
});

test("shear propagates with a lag and settles smoothly", () => {
  const center = sample(0.5, 0.5);
  const equilibrium = sample(0.5, 0) / 2;
  assert.ok(center > equilibrium * 0.6 && center < equilibrium * 0.95);
  assert.ok(sample(0.001, 0) < 0.0001);
  assert.ok(sample(0.999, 0.5) > 0.4999);
});

test("the interpolated field is bounded and monotone in time and distance", () => {
  for (let i = 0; i < 509; i++) {
    for (let j = 0; j < 103; j++) {
      const t = i / 509, d = j / 103;
      const value = sample(t, d);
      assert.ok(value >= 0 && value <= 1);
      assert.ok(sample((i + 1) / 509, d) >= value);
      assert.ok(sample(t, (j + 1) / 103) <= value);
    }
  }
});

test("scrubbing outside the timeline clamps to the endpoints", () => {
  const before = sample(0.56, 0.65);
  assert.equal(sample(2, 0.75), 0.25);
  assert.equal(sample(-0.1, 0.2), 0);
  assert.equal(sample(0.56, 0.65), before);
});
