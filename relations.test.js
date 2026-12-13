const test=require("node:test");
const assert=require("node:assert/strict");
const S=require("./engine.js");
const D=require("./disk.js");
const H=require("./homology.js");
const B=require("./threebraid.js");
const {reduce}=require("./relations.js");
const caps=D.base(), torus=D.addHandle([],0,0), row=B.example().features;
const puncture=(x,y,i)=>({type:"puncture",x,y,id:"p"+i,r:0});
const move=(op,...pair)=>({op,pair});
const handle=op=>move(op,"h1","h2");
const cap=op=>move(op,"c1","c2");
const left=op=>move(op,"p1","p2");
const right=op=>move(op,"p2","p3");
const inv=m=>({...m,op:m.op.endsWith("-")?m.op[0]:m.op+"-"});
const invert=word=>word.slice().reverse().map(inv);
function check(features,moves) {
  const snapshot=JSON.stringify({features,moves});
  const result=reduce(features,moves);
  assert.equal(JSON.stringify({features,moves}),snapshot);
  assert.deepEqual(H.matrix(features,result.moves),H.matrix(features,moves));
  assert.deepEqual(reduce(features,result.moves),{moves:result.moves,rules:[]});
  return result;
}

test("inverse cancellation respects the pair, its order, and the type of feature",()=>{
  const positions=[-0.6,-.2,.2,.6].map((x,i)=>puncture(x,0,i+1));
  const a=left("H"),b=move("H","p3","p4");
  assert.deepEqual(check(positions,[a,b,inv(b),inv(a)]).moves,[]);
  assert.deepEqual(check(row,[a,move("H-","p2","p1")]).moves,[]);
  assert.deepEqual(check(caps,[cap("T"),move("T","c2","c1")]).moves,[]);
  assert.equal(check(caps,[cap("T"),move("T-","c2","c1")]).moves.length,2);
  assert.deepEqual(check(torus,[handle("A"),move("A-","h2","h1")]).moves,[]);
  assert.deepEqual(check(torus,[handle("B"),move("B-","h2","h1")]).moves,[]);
  const holes=D.add(D.add([],"boundary",-.4,0),"boundary",.4,0);
  const d=move("D","b1","b2");
  assert.deepEqual(check(holes,[d,d,inv(d)]).moves,[d]);
  assert.deepEqual(check(holes,[d,d]).moves,[d,d]);
});

test("the half twist square is a full twist only for two punctures",()=>{
  assert.deepEqual(check(row,[left("H"),left("H")]),{moves:[left("D")],rules:["Half twist square"]});
  assert.deepEqual(check(row,[left("D-"),left("H")]).moves,[left("H-")]);
  assert.deepEqual(check(row,[left("D"),left("H-"),left("H-")]).moves,[]);
  const mixed=D.add(D.add([],"boundary",-.4,0),"puncture",.4,0);
  const invalid=move("H","b1","p1");
  assert.deepEqual(reduce(mixed,[invalid,inv(invalid)]).moves,[invalid,inv(invalid)]);
});

test("the one-holed Klein bottle normal form includes the slide square and conjugation",()=>{
  assert.deepEqual(check(caps,[cap("Y"),cap("Y")]).moves,[cap("U"),cap("U")]);
  assert.deepEqual(check(caps,["U","T","U-","T"].map(cap)).moves,[]);
  assert.deepEqual(check(caps,["T","U"].map(cap)).moves,[cap("Y")]);
  assert.deepEqual(check(caps,["U","T"].map(cap)).moves,[move("Y","c2","c1")]);
  const alpha=["T","T-","U","U-","Y","Y-"].flatMap(op=>[cap(op),move(op,"c2","c1")]);
  function state(word) {
    const elementary=word.flatMap(m=>S.expand([m.op]).map(p=>{
      const flip=p.type==="T" && m.pair[0]==="c2"?-1:1;
      return p.type+(p.sign*flip<0?"-":"");
    }));
    const {k,j}=S.frame(elementary);
    return [k,j];
  }
  for(const a of alpha) for(const b of alpha) for(const c of alpha) {
    const word=[a,b,c], {moves}=reduce(caps,word);
    assert.deepEqual(state(moves),state(word));
  }
});

test("a braid relator cancels on a handle and on consecutive punctures, preserving central twists",()=>{
  for(const [f,x,y] of [[torus,handle("A"),handle("B")],[row,left("H"),right("H")]]) {
    const relator=[x,y,x,inv(y),inv(x),inv(y)];
    assert.deepEqual(check(f,relator),{moves:[],rules:["Braid relation"]});
    assert.deepEqual(check(f,invert(relator)).moves,[]);
    assert.deepEqual(check(f,[x,y,x,inv(y)]).moves,[y,x]);
    const central=[x,y,x,y,x,y];
    assert.ok(check(f,central).moves.length);
    assert.ok(check(f,[...central,...central]).moves.length);
    assert.deepEqual(check(f,[...central,x,...invert(central),inv(x)]).moves,[]);
  }
  const tilted=row.map((p,i)=>({...p,y:i===2?.1:0}));
  const word=[left("H"),right("H"),left("H"),right("H-")];
  assert.deepEqual(check(tilted,word).moves,word);
  const nonAdjacent=move("H","p1","p3");
  const unknown=[nonAdjacent,right("H"),nonAdjacent,right("H-")];
  assert.deepEqual(check(row,unknown).moves,unknown);
});

test("disjoint supports commute, while detours and crossing supports remain in place",()=>{
  const x=left("H"),y=move("H","p3","p4");
  const disjoint=[-.75,-.32,.32,.75].map((x,i)=>puncture(x,0,i+1));
  const word=[x,y,inv(x)];
  const result=check(disjoint,word);
  assert.deepEqual(result.moves,[y]);
  assert.ok(result.rules.includes("Disjoint supports"));
  const detour=disjoint.concat(puncture(-.5,0,5));
  assert.deepEqual(check(detour,word).moves,word);
  const cross=[[-.6,0],[.6,0],[0,-.6],[0,.6]].map(([x,y],i)=>puncture(x,y,i+1));
  assert.deepEqual(check(cross,word).moves,word);
  const a=cap("U"),b=left("D");
  const mixed=D.add(D.add(caps,"puncture",-.35,.55),"puncture",.35,.55);
  assert.deepEqual(check(mixed,[a,b,inv(a)]).moves,[b]);
});

test("unary rim twists and other unknown operations stay opaque",()=>{
  for(const op of [move("R","outer"),move("R-","b1"),move("X","p1","p2")]) {
    const word=[left("H"),op,left("H-")];
    assert.deepEqual(reduce(row,word),{moves:word,rules:[]});
    const copy=reduce(row,[op]).moves[0];
    assert.notEqual(copy,op);
    assert.notEqual(copy.pair,op.pair);
  }
});

test("long products shorten in batches, including inverse conjugates",()=>{
  const x=left("H"),y=right("H");
  const relator=[x,y,x,inv(y),inv(x),inv(y)];
  const conjugator=[x,inv(y),x,y,inv(x)];
  const word=[...conjugator,...Array(100).fill(relator).flat(),...invert(conjugator)];
  assert.deepEqual(reduce(row,word).moves,[]);
  assert.deepEqual(reduce(row,Array(513).fill(x)).moves,[...Array(256).fill(left("D")),x]);
});

test("a deterministic braid sample preserves the integral lift and signed exponent",()=>{
  const alpha=["H","H-","D","D-"].flatMap(op=>[left(op),right(op)]);
  const exponent=w=>w.reduce((s,m)=>s+(m.op[0]==="D"?2:1)*(m.op.endsWith("-")?-1:1),0);
  let seed=701;
  for(let i=0;i<280;i++) {
    const word=Array.from({length:12},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return alpha[seed>>>29];
    });
    const {moves}=reduce(row,word);
    assert.deepEqual(B.classify(row,moves).matrix,B.classify(row,word).matrix);
    assert.equal(exponent(moves),exponent(word));
    assert.ok(moves.length<=word.length);
  }
});
