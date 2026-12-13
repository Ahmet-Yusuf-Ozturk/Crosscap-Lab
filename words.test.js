const test=require("node:test");
const assert=require("node:assert/strict");
const D=require("./disk.js"), W=require("./words.js"), B=require("./threebraid.js");
const Timeline=require("./timeline.js");
const inv=word=>word.slice().reverse().map(m=>({...m,op:m.op.endsWith("-")?m.op[0]:m.op+"-"}));

test("the four-holed sphere example cancels with its boundary twists, in either direction",()=>{
  const data=W.example(), {features,moves}=data, {inside,outside}=W.lantern(features);
  const before=JSON.stringify(data);
  for(const word of [moves,inv(moves),[...inside.slice(1),inside[0],...inv(outside)]]) {
    const result=W.reduce(features,word);
    assert.deepEqual(result.moves,[]);
    assert.ok(result.rules.includes("Lantern relation"));
  }
  assert.deepEqual(W.reduce(features,outside).moves,inside);
  assert.deepEqual(W.reduce(features,inv(outside)).moves,inv(inside));
  assert.ok(W.reduce(features,[...inside].reverse().concat(inv(outside))).moves.length);
  assert.equal(JSON.stringify(data),before);
  assert.deepEqual(D.readProject(before),data);
});

// Measure each image independently of the rewrite rules. Cut the disk
// along three parallel rays from the holes and freely reduce crossings.
function crossings(features,line) {
  const stack=[], u=p=>p.x+.138*p.y;
  for(let i=1;i<line.length;i++) {
    const a=line[i-1], b=line[i];
    for(const mark of features) {
      if((u(a)<u(mark))===(u(b)<u(mark))) continue;
      const y=a.y+(b.y-a.y)*(u(mark)-u(a))/(u(b)-u(a));
      if(y<=mark.y) continue;
      const v=(u(a)<u(b)?1:-1)*Number(mark.id[1]);
      if(stack.at(-1)===-v) stack.pop();
      else stack.push(v);
    }
  }
  return stack;
}
test("both lantern products give the same reduced crossings on three boundary-to-boundary arcs",()=>{
  const {features}=W.example(), {inside,outside}=W.lantern(features);
  for(const [i,{x,r}] of features.entries()) {
    const path={kind:"arc",pieces:[[{x,y:-Math.sqrt(1-x*x)},{x,y:-r}]]};
    const trace=word=>crossings(features,D.compile(features,word,path).frame().lines[0]);
    const expected=[-3,-2,-1,-(i+1)];
    assert.deepEqual(trace(inside),expected);
    assert.deepEqual(trace(outside),expected);
    if(i===2) assert.notDeepEqual(trace(inside.slice().reverse()),expected);
  }
});

test("marked points omit peripheral twists, and the central full twist is retained",()=>{
  const {features,moves}=B.example();
  const {inside,outside}=W.lantern(features);
  assert.deepEqual(outside,[{op:"R",pair:["outer"]}]);
  assert.deepEqual(W.reduce(features,inside).moves,outside);
  const chain=Array.from({length:6},(_,i)=>({...moves[i%2],op:"H"}));
  assert.deepEqual(W.reduce(features,chain).moves,outside);
  assert.deepEqual(W.reduce(features,inv(chain)).moves,inv(outside));
  const mixed=W.example().features;
  mixed[1]=features[1];
  assert.deepEqual(W.lantern(mixed).outside.map(m=>m.pair[0]),["outer","b1","b3"]);
});

test("the lantern respects the selected routes, orientations and support",()=>{
  const {features,moves}=W.example();
  features[1].y=.42;
  assert.equal(W.reduce(features,moves).moves.length,0);
  features[1].y=-.42;
  assert.ok(W.reduce(features,moves).moves.length);
  features[1].y=-.01;
  assert.equal(W.lantern(features),null);
  const more=D.add(features,"puncture",.13,.47);
  assert.equal(W.lantern(more),null);
  assert.ok(W.reduce(more,moves).moves.length);
  for(const op of ["Z","R","A","H"]) {
    const invalid={op,pair:op==="R"?["p1"]:["b1","b2"]};
    assert.throws(()=>W.reduce(more,[invalid,...inv([invalid])]));
  }
});

test("saved slide work is reused only for the same input and geometry",()=>{
  const {features,moves,path}=B.example(), slides=new Map();
  const run=()=>Timeline.create(D.compile(features,moves,path),features,moves,"arc",{slides}).frame();
  run();
  const first=slides.get(0);
  assert.ok(first);
  moves[1].op="D-";
  run();
  assert.equal(slides.get(0).interpolate,first.interpolate);
  features[0].x+=.01;
  run();
  assert.notEqual(slides.get(0).interpolate,first.interpolate);
});

test("two-chain and double transposition keep the boundary twist on their precise surfaces",()=>{
  const torus=D.addHandle([],0,0);
  const chain=Array.from({length:12},(_,i)=>({op:i%2?"B":"A",pair:["h1","h2"]}));
  const double=Array(2).fill({op:"U",pair:["c1","c2"]});
  const rim=[{op:"R",pair:["outer"]}];
  for(const [features,word] of [[torus,chain],[D.base(),double]]) {
    assert.deepEqual(W.reduce(features,word).moves,rim);
    assert.deepEqual(W.reduce(features,inv(word)).moves,inv(rim));
    assert.deepEqual(W.reduce(features,[...word,...inv(rim)]).moves,[]);
    const extra=D.add(features,"puncture",0,.65);
    assert.ok(W.reduce(extra,word).moves.length>1);
  }
});

test("the animation preview respects temporary cuts and never changes the next input",()=>{
  const {features,moves,path}=B.example();
  moves[1].op="D-";
  const plan=D.compile(features,moves,path);
  const cut=plan.frame(1.4,{preview:true}), full=plan.frame(1.4);
  assert.equal(cut.state.cut,true);
  assert.equal(cut.lines.length,full.lines.length);
  assert.ok(cut.lines.flat().length<full.lines.flat().length);
  const ends=lines=>lines.map(l=>[l[0],l.at(-1)]);
  assert.deepEqual(ends(cut.lines),ends(full.lines));
  assert.deepEqual(plan.frame(2,{preview:true}).lines,D.compile(features,moves,path).frame().lines);
});
