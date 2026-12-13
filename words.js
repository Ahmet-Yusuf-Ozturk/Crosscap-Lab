// Exact reductions use the topology of the disk before any display caps.
// All products below are written in chronological order.
(function () {
  "use strict";
  const D=typeof module==="undefined" ? globalThis.CrosscapLab : require("./disk.js");
  const Rules=typeof module==="undefined" ? globalThis.Relations : require("./relations.js");
  const negative=m=>m.op.endsWith("-");
  const inverse=m=>({op:negative(m)?m.op[0]:m.op+"-",pair:m.pair.slice()});
  const rim=id=>({op:"R",pair:[id]});
  const twist=(a,b)=>({op:"D",pair:[a.id,b.id]});
  const samePair=(m,n)=>m.pair.length===2 && m.pair.every(id=>n.pair.includes(id));

  // Farb and Margalit, Prop. 5.1. Work on the entire four-holed
  // sphere, also allowing a subset of the inner holes to be marked
  // points. A peripheral twist at a marked point disappears.
  function lantern(features) {
    if(features.length!==3 || features.some(f=>!["puncture","boundary"].includes(f.type))) return null;
    const [a,b,c]=features.slice().sort((p,q)=>p.x-q.x||p.y-q.y);
    const collinear=a.y===b.y && b.y===c.y;
    const turns=(c.x-a.x)*(b.y-a.y)-(c.y-a.y)*(b.x-a.x);
    const inside=[twist(b,c),twist(a,c),twist(a,b)];
    // For a straight triangle the oriented order of its sides matters.
    // On a horizontal row, chart() routes the long connector under
    // the middle point exactly when the left ID sorts before the right.
    if(!collinear && (Math.abs(turns)<1e-8 || inside.some(m=>D.chart(features,m.pair).detours))) return null;
    if(collinear ? a.id>c.id : turns<0) inside.reverse();
    const outside=[rim("outer"),...features.filter(f=>f.type==="boundary").map(f=>rim(f.id))];
    return {inside,outside,collinear,adjacent:[twist(a,b),twist(b,c)]};
  }

  function pass(features,word) {
    const rules=new Set(), group=lantern(features), counts=new Map();
    function count(m) {
      const id=m.pair[0], old=counts.get(id)||0, sign=negative(m)?-1:1;
      if(old*sign<0) rules.add("Boundary twist cancellation");
      counts.set(id,old+sign);
    }
    // All maps in the lab have representatives fixing a boundary
    // collar. Boundary twists can therefore move past any generator.
    let rest=[];
    for(const m of word) {
      if(m.op[0]==="R") count(m);
      else rest.push(m);
    }
    // On a torus with just its outer boundary, the regular neighborhood
    // of the meridian and longitude has boundary parallel to that rim.
    // Extra marks invalidate this identification (Farb–Margalit 4.12).
    if(features.length===2 && features.every(f=>f.type==="handle")) {
      for(let i=0;i+12<=rest.length;) {
        const m=rest[i];
        if(rest.slice(i,i+12).every((n,k)=>negative(n)===negative(m) &&
           n.op[0]===(k%2?(m.op[0]==="A"?"B":"A"):m.op[0]))) {
          count(negative(m)?inverse(rim("outer")):rim("outer"));
          rest.splice(i,12);
          rules.add("Two-chain relation");
          i=Math.max(0,i-11);
        } else i++;
      }
    }
    if(group) {
      const {inside,outside,collinear,adjacent}=group;
      for(let i=0;i<rest.length;) {
        const sign=negative(rest[i]) ? -1 : 1;
        const match=(m,j)=>m && (negative(m)?-1:1)===sign && m.op[0]==="D" && samePair(m,inside[(j+3)%3]);
        const first=inside.findIndex(t=>samePair(rest[i],t));
        const triple=first>=0 && [0,1,2].every(j=>match(rest[i+j],first+sign*j));
        const cost=outside.reduce((n,m)=>n+((counts.get(m.pair[0])||0)*sign<0?-1:1),0);
        // The two adjacent half twists on a three-puncture disk also
        // realize the full twist as (H12 H23)^3. Keep the outer twist.
        const chain=collinear && outside.length===1 && rest.length>=i+6 &&
          [0,1].some(start=>rest.slice(i,i+6).every((m,k)=>m.op===rest[i].op &&
            m.op[0]==="H" && samePair(m,adjacent[(start+k)%2])));
        if((triple && cost<3) || chain) {
          rules.add(chain?"Three-strand full twist":"Lantern relation");
          for(const m of outside) count(sign>0?m:inverse(m));
          rest.splice(i,chain?6:3);
          i=Math.max(0,i-5);
        } else i++;
      }
      if(outside.length===4) {
        for(const sign of [1,-1]) {
          while(outside.every(m=>sign*(counts.get(m.pair[0])||0)>0)) {
            for(const m of outside) counts.set(m.pair[0],counts.get(m.pair[0])-sign);
            rest.push(...(sign>0?inside:inside.slice().reverse().map(inverse)));
            rules.add("Lantern relation");
          }
        }
      }
    }
    const reduced=Rules.reduce(features,rest);
    for(const rule of reduced.rules) rules.add(rule);
    const moves=reduced.moves.slice();
    // Only on the one-holed Klein bottle does a full turn of this
    // two-crosscap patch necessarily enclose the whole surface.
    if(features.length===2 && features.every(f=>f.type==="crosscap")) {
      for(let i=moves.length-1;i>0;i--) {
        const m=moves[i];
        if(m.op[0]==="U" && m.op===moves[i-1].op) {
          count(negative(m)?inverse(rim("outer")):rim("outer"));
          moves.splice(i-1,2);
          rules.add("Double transposition");
          i--;
        }
      }
    }
    for(const [id,n] of counts) for(let i=0;i<Math.abs(n);i++) moves.push(n<0?inverse(rim(id)):rim(id));
    return {moves,rules:[...rules]};
  }
  const cost=moves=>moves.reduce((v,m)=>v+(m.op[0]==="Y"?2:1),0);
  function reduce(features,moves) {
    D.check(features);
    if(!Array.isArray(moves) || moves.some(m=>typeof m?.op!=="string" ||
        !/^[UTYHDABR]-?$/.test(m.op) || !Array.isArray(m.pair))) throw new RangeError("Check the generators and their targets.");
    let result=moves.map(m=>({op:m.op,pair:m.pair.slice()}));
    const rules=new Set();
    // Validate before reducing, so an invalid inverse pair never vanishes.
    if (moves.length) {
      const H=typeof module==="undefined" ? globalThis.Homology : require("./homology.js");
      H.matrix(features,result);
    }
    while(result.length>=2) {
      const step=pass(features,result);
      if(step.moves.length>=result.length && cost(step.moves)>=cost(result)) break;
      if(step.moves.length>result.length || cost(step.moves)>cost(result)) break;
      for(const name of step.rules) rules.add(name);
      result=step.moves;
    }
    return {moves:result,rules:[...rules]};
  }
  function example() {
    const features=[-.54,0,.54].map((x,i)=>({id:"b"+(i+1),type:"boundary",x,y:0,r:.105}));
    const {inside,outside}=lantern(features);
    const moves=[...inside,...outside.map(inverse)];
    const x=features[0].x;
    const path={kind:"arc",name:"Lantern arc",pieces:[[{x,y:-Math.sqrt(1-x*x)},{x,y:-features[0].r}]]};
    return {features,moves,path,time:0,version:1,planar:true};
  }
  const api={lantern,reduce,example};
  if(typeof module!=="undefined") module.exports=api;
  else globalThis.Words=api;
})();
