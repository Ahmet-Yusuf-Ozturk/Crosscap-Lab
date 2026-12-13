const test = require("node:test");
const assert = require("node:assert/strict");
const Disk = require("./disk.js");

// Count transverse intersections between nonconsecutive planar segments.
// This is a regression test for a known simple input, not a general test
// for simplicity in the quotient (e.g. shared seam points, tangencies).
function crossings(lines) {
  const side = (a,b,c) => (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x);
  const segments = [];
  for (const line of lines) {
    for (let i=1; i<line.length; i++) {
      const a = line[i-1], b = line[i];
      segments.push({ a, b, left: Math.min(a.x,b.x), right: Math.max(a.x,b.x) });
    }
  }
  segments.sort((s,t) => s.left - t.left);
  let n = 0;
  for (const [i,{ a,b,right }] of segments.entries()) {
    for (let j=i+1; j<segments.length && segments[j].left<=right; j++) {
      const {a:c,b:d} = segments[j];
      if (a===d || b===c) continue;
      if (side(a,b,c)*side(a,b,d)<0 && side(c,d,a)*side(c,d,b)<0) n++;
    }
  }
  return n;
}

test("the simple arc in the built-in example has no false crossings after transport", () => {
  const {features,moves,path} = Disk.example();
  const plan = Disk.compile(features, moves, path);
  const times = [0, .5, 1, 1.5, 2, 2.25, 2.36, 2.38, 2.4, 2.5, 2.72, 2.75, 3];
  const counts = times.map(t => crossings(plan.frame(t).lines));
  assert.deepEqual(counts, counts.map(() => 0));
});
