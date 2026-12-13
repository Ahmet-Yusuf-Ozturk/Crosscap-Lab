const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("./disk");
const T = require("./tighten");
const S = require("./engine");
const {example} = require("./threebraid");

function comparison() {
  const {features:f,moves:m,path:p} = example();
  m[1].op="D-";
  const plan=D.compile(f,m,p);
  return {f,m,p,plan,view:T.view(plan,f,m,p.kind)};
}

// Independent invariant for the horizontal puncture example. Record
// intersections with disjoint upward rays in path order, then freely reduce.
function rayWord(f,line) {
  const stack=[];
  for (let i=1;i<line.length;i++) {
    const a=line[i-1], b=line[i], hits=[];
    for (const [k,p] of f.entries()) {
      if ((a.x<p.x)===(b.x<p.x)) continue;
      const t=(p.x-a.x)/(b.x-a.x);
      if (a.y+t*(b.y-a.y)>p.y) hits.push({t,n:(k+1)*Math.sign(b.x-a.x)});
    }
    for (const {n} of hits.sort((a,b)=>a.t-b.t)) {
      if (stack.at(-1)===-n) stack.pop();
      else stack.push(n);
    }
  }
  return stack;
}

test("left divider H₁₂ then D₂₃ inverse gives separated lanes with the same reduced word",()=>{
  const {f,p,plan,view}=comparison();
  const raw=plan.frame().lines;
  const result=view();
  assert.ok(result.tidy && result.shorter>.36);
  assert.equal(result.lines.length,1);
  const [line]=result.lines;
  assert.deepEqual([line[0],line.at(-1)],p.pieces[0]);
  assert.equal(D.validate("arc",result.lines,f),"");
  assert.deepEqual(D.coordinates(f,result.lines,"arc"),D.coordinates(f,raw,"arc"));
  const word=rayWord(f,raw[0]);
  assert.ok(word.length>2);
  assert.deepEqual(rayWord(f,line),word);
  // Test separation on a transversal halfway between the last two marks.
  const heights=[];
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i];
    if((a.x<.31)!==(b.x<.31)) heights.push(a.y+(b.y-a.y)*(.31-a.x)/(b.x-a.x));
  }
  heights.sort((a,b)=>a-b);
  assert.equal(heights.length,4);
  for(let i=1;i<heights.length;i++) assert.ok(heights[i]-heights[i-1]>.09);
  assert.deepEqual(view(0).lines,plan.frame(0).lines);
  assert.deepEqual(plan.frame().lines,raw);
});

test("7 and 7.5 second previews respect the temporary cut and both moving lips",()=>{
  const {f,m,plan,view}=comparison();
  const next=D.compile(f,[m[1]],{kind:"arc",pieces:view(1).lines});
  for (const t of [1.4,1.5]) {
    const frame=view(t), reference=next.frame(t-1);
    assert.ok(frame.state.cut && frame.tidy);
    assert.equal(frame.lines.length,3);
    assert.ok(T.length(frame.lines)<T.length(plan.frame(t).lines)*.85);
    const r=p=>S.radius(frame.patch.toLocal(p));
    for (const [j,l] of frame.lines.entries()) {
      for (const k of [0,-1]) assert.deepEqual(l.at(k),reference.lines[j].at(k));
      if (j>0) assert.ok(Math.abs(r(l[0])-frame.patch.cutRadius)<1e-8);
      if (j<2) assert.ok(Math.abs(r(l.at(-1))-frame.patch.cutRadius)<1e-8);
      for(const p of l.slice(1,-1)) assert.equal(r(p)<frame.patch.cutRadius,j===1);
    }
  }
});

test("preserve exact cancellation and decline degenerate or unresolved attempts",()=>{
  const f=D.base(),pair=["c1","c2"],m=[{op:"U",pair},{op:"U-",pair}];
  const plan=D.compile(f,m,{kind:"arc",...D.presets(f).arc[0]});
  assert.deepEqual(T.view(plan,f,m,"arc")().lines,plan.frame(0).lines);
  const invalid=[[{x:-1,y:0},{x:-.8,y:0}],[{x:.8,y:0},{x:1,y:0}]];
  assert.equal(T.arrange(f,invalid,"arc").changed,false);
});

test("every accepted seam layout is valid with the same ordered jumps and absolute class",()=>{
  for (const [f,ops] of [[D.addHandle([],0,0,.14,.78),["A","B","A-","B-"]],[D.base(),["T","Y","U"]]]) {
    const presets=D.presets(f);
    let changed=0;
    for (const kind of ["arc","curve"]) for (const path of presets[kind]) for (const op of ops) {
      const m=[{op,pair:f.map(h=>h.id)}];
      const plan=D.compile(f,m,{kind,...path});
      const raw=plan.frame().lines, result=T.view(plan,f,m,kind)();
      if (!result.tidy) {assert.deepEqual(result.lines,raw); continue;}
      changed++;
      assert.equal(D.validate(kind,result.lines,f),"");
      assert.deepEqual(D.coordinates(f,result.lines,kind),D.coordinates(f,raw,kind));
      assert.ok(T.length(result.lines)<T.length(raw));
      const original=D.sew(f,raw);
      assert.equal(result.lines.length,original.length);
      if (kind==="arc" || S.distance(original[0][0],original.at(-1).at(-1))>1e-8) {
        for (const [i,line] of result.lines.entries()) {
          for (const j of [0,-1]) assert.deepEqual(line.at(j),original[i].at(j));
        }
      }
    }
    assert.ok(changed>=3);
  }
});

test("puncture endpoints and closed loops survive rounding",()=>{
  const f=example().features, m=[{op:"H",pair:["p1","p2"]}];
  for (const kind of ["arc","curve"]) {
    const plan=D.compile(f,m,{kind,...D.presets(f)[kind][1]});
    const raw=plan.frame().lines, frame=T.view(plan,f,m,kind)();
    assert.ok(frame.tidy);
    assert.equal(D.validate(kind,frame.lines,f),"");
    if (kind==="curve") {
      assert.deepEqual(frame.lines[0][0],frame.lines[0].at(-1));
      assert.deepEqual(D.coordinates(f,frame.lines,kind),D.coordinates(f,raw,kind));
    } else {
      assert.deepEqual(frame.lines[0][0],raw[0][0]);
      assert.deepEqual(frame.lines[0].at(-1),raw[0].at(-1));
    }
  }
});
