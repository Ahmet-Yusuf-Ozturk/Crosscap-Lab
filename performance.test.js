const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("./disk.js");
const T = require("./tighten.js");
const Timeline = require("./timeline.js");
const {example} = require("./threebraid.js");

// Independently read the reduced word of an arc in the punctured disk
// against disjoint upward rays. This distinguishes many paths with the
// same integral homology and in particular detects lost turns.
function crossings(lines,features) {
  const forward=features.slice().sort((a,b)=>a.x-b.x);
  const backward=forward.slice().reverse(), stack=[];
  for (const line of lines) for (let i=1;i<line.length;i++) {
    const a=line[i-1], b=line[i], sign=b.x>a.x ? 1 : -1;
    for (const f of sign>0 ? forward : backward) {
      if ((a.x<f.x)===(b.x<f.x)) continue;
      const y=a.y+(b.y-a.y)*(f.x-a.x)/(b.x-a.x);
      if (y<f.y) continue;
      const letter=sign*(features.indexOf(f)+1);
      if (stack.at(-1)===-letter) stack.pop();
      else stack.push(letter);
    }
  }
  return stack;
}

function checkSlides(features,moves,path,onlyEnd=false) {
  const plan=D.compile(features,moves,path);
  const view=Timeline.create(plan,features,moves,path.kind,{onlyEnd});
  const slides=view.phases.filter(p=>p.tightening);
  assert.equal(slides.length,onlyEnd ? 1 : moves.length);
  const counts=[];
  for (const {start,end} of slides) {
    const mapped=view.frame(start).lines, settled=view.frame(end).lines;
    assert.ok(T.length(settled)<T.length(mapped));
    const braid=path.kind==="arc" && features.every(f=>f.type==="puncture");
    const word=braid && crossings(mapped,features);
    if (braid) counts.push(word.length);
    if(braid && moves.length===7 && end===view.duration) {
      const comparison=view.frame(end).spaced;
      assert.ok(comparison.shorter>.3);
      assert.deepEqual(comparison.labels,{p1:"p1",p2:"p2",p3:"p3"});
      assert.equal(comparison.patch,null);
      assert.deepEqual(crossings(comparison.lines,features),word);
      assert.ok(D.simple(comparison.lines));
      assert.equal(D.validate(path.kind,comparison.lines,features),"");
    }
    for (const lines of [view.frame((start+end)/2).lines,settled]) {
      assert.equal(D.validate(path.kind,lines,features),"");
      assert.ok(D.simple(lines));
      assert.deepEqual(D.coordinates(features,lines,path.kind),D.coordinates(features,mapped,path.kind));
      if (braid) assert.deepEqual(crossings(lines,features),word);
    }
  }
  const final=view.frame();
  assert.ok(!final.limited && !final.rejected && final.shorter>0);
  const expected=plan.matrix.map(row=>row.reduce((s,v,i)=>s+v*plan.coordinates[i],0));
  assert.deepEqual(D.coordinates(features,final.lines,path.kind),expected);
  return counts;
}

test("seven alternating braid moves retain all turns through global and local slides",()=>{
  const {features,moves,path}=example();
  moves[1].op="D-";
  const word=Array.from({length:7},(_,i)=>moves[i%2]);
  assert.deepEqual(checkSlides(features,word,path),[2,6,12,28,50,110,192]);
});

test("a dense eighth move offers a shorter static comparison without changing playback",()=>{
  const {features,moves,path}=example();
  moves[1].op="D-";
  const word=Array.from({length:8},(_,i)=>moves[i%2]);
  const plan=D.compile(features,word,path);
  const view=Timeline.create(plan,features,word,path.kind);
  const final=view.frame();
  assert.ok(final.limited);
  assert.ok(final.spaced?.shorter>.40);
  assert.deepEqual(final.spaced.labels,{p1:"p1",p2:"p2",p3:"p3"});
  const shorter=final.spaced.lines;
  assert.ok(D.simple(shorter));
  assert.equal(D.validate(path.kind,shorter,features),"");
  assert.deepEqual(crossings(shorter,features),crossings(final.lines,features));
  assert.deepEqual(shorter.map(l=>[l[0],l.at(-1)]),final.lines.map(l=>[l[0],l.at(-1)]));
  assert.deepEqual(D.coordinates(features,shorter,path.kind),D.coordinates(features,final.lines,path.kind));
  assert.ok(!view.frame(view.duration-.1,{preview:true}).spaced);
  assert.equal(view.frame().lines,final.lines);
});

test("five alternating handle twists still shorten through sewn seam hits",()=>{
  const features=D.addHandle([],0,0,.14,.78);
  const path={kind:"arc",...D.presets(features).arc[0]};
  const moves=["A","B-","A","B-","A"].map(op=>({op,pair:["h1","h2"]}));
  checkSlides(features,moves,path);
});

test("a closed curve keeps a common base point while the braid slides",()=>{
  const {features,moves}=example();
  moves[1].op="D-";
  const path={kind:"curve",...D.presets(features).curve[0]};
  checkSlides(features,[...moves,...moves],path);
});

test("a dozen crosscap slides can settle together in their original chart",()=>{
  const features=D.base();
  const path={kind:"arc",...D.presets(features).arc[0]};
  const moves=Array(12).fill({op:"Y",pair:["c1","c2"]});
  checkSlides(features,moves,path,true);
});
