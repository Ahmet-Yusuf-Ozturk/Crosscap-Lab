// Exact shortening rules in playback order. Each accepted replacement
// follows a local relation. No curve sampling or homology comparison is
// used to decide equality. Unknown generators are barriers.
(function () {
  "use strict";
  const D = typeof module === "undefined" ? globalThis.CrosscapLab : require("./disk.js");
  const signed = (op, sign) => op + (sign < 0 ? "-" : "");
  const make = (op, sign, pair) => ({op:signed(op,sign), pair:pair.slice()});
  const copy = m => ({...m, ...(Array.isArray(m.pair) ? {pair:m.pair.slice()} : {})});
  const cost = moves => moves.reduce((n,m)=>n+(m.op[0]==="Y" ? 2 : 1),0);
  const improves = (a,b) => b.length<a.length || (b.length===a.length && cost(b)<cost(a));

  // For xyx=yxy put a=xyx and b=xy. Then z=a²=b³ commutes with
  // a and b, x=b⁻¹a and y=a⁻¹b². Collect powers of z explicitly and
  // reduce alternating a and b syllables. Equal keys give an equality
  // by these substitutions alone. Dropping z would lose boundary twists.
  // See Farb–Margalit, §§3.5 and 9.2. A syllable is a (0), b (1) or b² (2).
  function letter(state, code) {
    const word=state.word;
    function a() {
      if (word.at(-1)===0) { word.pop(); state.z++; }
      else word.push(0);
    }
    function b(n) {
      if (word.at(-1)>0) n+=word.pop();
      if (n>=3) { n-=3; state.z++; }
      if (n) word.push(n);
    }
    // Codes ±1,±2 are x,y. Codes ±3,±4 are x²,y².
    for(let i=0;i<(Math.abs(code)>2 ? 2 : 1);i++) {
      if (Math.abs(code)%2) {
        if (code>0) {state.z--; b(2); a();}
        else {state.z--; a(); b(1);}
      } else {
        if (code>0) {state.z--; a(); b(2);}
        else {state.z--; b(1); a();}
      }
    }
  }
  const key = state => state.z+"/"+state.word.join("");
  const tables = new Map();
  // A small breadth-first table finds short representatives, including
  // mixed signs. The search bound only affects how many matches we find.
  function shortWords(squares) {
    if(tables.has(squares)) return tables.get(squares);
    const alphabet=squares?[1,-1,2,-2,3,-3,4,-4]:[1,-1,2,-2];
    const out=new Map([["0/",[]]]);
    let layer=[{word:[],z:0,path:[]}];
    for(let k=0;k<(squares?4:5);k++) {
      const next=[];
      for(const s of layer) for(const code of alphabet) {
        const t={word:s.word.slice(),z:s.z};
        letter(t,code);
        const id=key(t);
        if(out.has(id)) continue;
        t.path=[...s.path,code];
        out.set(id,t.path);
        next.push(t);
      }
      layer=next;
    }
    tables.set(squares,out);
    return out;
  }

  function reduce(features, moves) {
    const work=moves.map(copy), rules=new Set();
    const byId=new Map(features.map((f,i)=>[f.id,{f,i}]));
    const row=features.length>=3 && features.every(f=>f.type==="puncture" && f.y===features[0].y)
      ? features.slice().sort((a,b)=>a.x-b.x) : [];
    const cache=new WeakMap(), routes=new Map();
    function inspect(m) {
      if(cache.has(m)) return cache.get(m);
      if(typeof m.op!=="string" || !/^[UTYABHD]-?$/.test(m.op) ||
         !Array.isArray(m.pair) || m.pair.length!==2) return null;
      let [l,r]=m.pair.map(id=>byId.get(id));
      if(!l || !r || l===r) return null;
      if(l.i>r.i) [l,r]=[r,l];
      const p=l.f, q=r.f, op=m.op[0], pair=[p.id,q.id];
      const caps=p.type==="crosscap" && q.type==="crosscap";
      const handle=p.type==="handle" && q.type==="handle" && p.mate===q.id && q.mate===p.id;
      const dots=p.type==="puncture" && q.type==="puncture";
      const planar=[p,q].every(f=>f.type==="puncture" || f.type==="boundary");
      if(!(caps?"UTY":handle?"AB":dots?"HD":planar?"D":"").includes(op)) return null;
      const a=row.indexOf(p), b=row.indexOf(q);
      const info={op,p,q,pair,id:pair.join(","),sign:m.op.endsWith("-")?-1:1,
        order:p.id===m.pair[0]?1:-1,caps,dots,handle,
        slot:Math.abs(a-b)===1?Math.min(a,b):-1};
      cache.set(m,info);
      return info;
    }
    // The core connector is the straight segment precisely in the
    // no-detour charts. Require disjoint bounding rectangles, enlarged
    // to include the actual endpoint circles. Supports can then be
    // shrunk to disjoint neighborhoods of the two marked segments.
    function straight(a) {
      if(!routes.has(a.id)) {
        try { routes.set(a.id,D.chart(features,a.pair,a.op).detours===0); }
        catch { routes.set(a.id,false); }
      }
      return routes.get(a.id);
    }
    function commute(a,b) {
      if(!a || !b || a.pair.some(id=>b.pair.includes(id))) return false;
      // A meridian may always be put in a small collar of its own rim.
      if(a.op==="A" || b.op==="A") return true;
      const before=(u,v,k)=>Math.max(u.p[k]+u.p.r,u.q[k]+u.q.r)+1e-9 <
        Math.min(v.p[k]-v.p.r,v.q[k]-v.q.r);
      return ["x","y"].some(k=>before(a,b,k)||before(b,a,k)) && straight(a) && straight(b);
    }

    function sameSupport(group) {
      const a=group[0], out=[];
      if(a.caps) {
        // U T U⁻¹ = T⁻¹, Y = U ∘ T, Y² = U². The incoming pair
        // order changes the sign of T, including inside a slide.
        let k=0,j=0;
        for(const m of group) {
          const flip=k%2 ? -1 : 1;
          if(m.op!=="U") j+=flip*m.order*(m.op==="Y"?1:m.sign);
          if(m.op!=="T") k+=m.sign;
        }
        for(let i=0;i<Math.abs(k);i++) {
          if(i<Math.abs(j)) {
            const reversed=(j<0)!==!!(i%2);
            out.push(make("Y",k,reversed?a.pair.slice().reverse():a.pair));
          } else out.push(make("U",k,a.pair));
        }
        for(let i=Math.abs(k);i<Math.abs(j);i++)
          out.push(make("T",k%2?-j:j,a.pair));
      } else {
        const n=group.reduce((s,m)=>s+m.sign*(a.dots && m.op==="D"?2:1),0);
        if(a.dots) {
          for(let j=1;j<Math.abs(n);j+=2) out.push(make("D",n,a.pair));
          if(n%2) out.push(make("H",n,a.pair));
        } else for(let j=0;j<Math.abs(n);j++) out.push(make(a.op,n,a.pair));
      }
      return out;
    }

    function collect() {
      let changed=false;
      for(let i=0;i<work.length-1;i++) {
        const a=inspect(work[i]);
        if(!a) continue;
        const group=[a], taken=[work[i]], skipped=[];
        let end=i;
        for(let j=i+1;j<work.length;j++) {
          const b=inspect(work[j]);
          if(!b) break;
          if(a.id===b.id && (!a.handle || a.op===b.op)) {
            if(!skipped.every(m=>commute(inspect(m),b))) break;
            group.push(b); taken.push(work[j]); end=j;
          } else {
            if(!commute(a,b)) break;
            skipped.push(work[j]);
          }
        }
        if(group.length<2) continue;
        const out=sameSupport(group);
        const gaps=end+1-i-group.length;
        if(!improves(taken,out)) {
          // A contiguous word already realizing the exact minimum of
          // this subgroup cannot have a shorter subword.
          if(!gaps) i=end;
          continue;
        }
        const between=skipped.slice(0,gaps);
        if(between.length) rules.add("Disjoint supports");
        if(a.caps && (group.some(m=>m.op!==a.op || (m.op==="Y" && m.order!==a.order)) ||
           a.op==="Y" && out.length)) rules.add("Crosscap slide relation");
        else if(a.dots && (group.some(m=>m.op!==a.op) || out.some(m=>m.op!==a.op)))
          rules.add("Half twist square");
        else rules.add("Inverse cancellation");
        work.splice(i,end+1-i,...out,...between);
        i+=out.length-1;
        changed=true;
      }
      return changed;
    }

    // A meridian and its handle's chosen longitude meet once. For a row
    // of punctures we admit only the two neighboring standard exchanges
    // of a consecutive triple. Non-adjacent charts can use other routes.
    function braid() {
      let changed=false;
      for(let i=0;i<work.length-2;i++) {
        const a=inspect(work[i]);
        if(!a || (!a.handle && a.slot<0)) continue;
        const s={word:[],z:0};
        let other, best, end;
        for(let j=i;j<work.length && j<i+128;j++) {
          const b=inspect(work[j]);
          if(!b) break;
          let code;
          if(a.handle) {
            if(b.id!==a.id) break;
            code=b.op==="A"?1:2;
            if(b.op!==a.op) other=b;
          } else {
            if(b.slot<0 || Math.abs(a.slot-b.slot)>1) break;
            if(b.slot!==a.slot) {
              if(other && other.slot!==b.slot) break;
              other=b;
            }
            code=(b.slot===a.slot?1:2)+(b.op==="D"?2:0);
          }
          letter(s,code*b.sign);
          // A dictionary word has at most 4×4 syllables (5×2 on a
          // handle). Longer keys cannot match, but may shrink later.
          if(!other || j-i<2 || s.word.length>(a.handle?10:16)) continue;
          const path=shortWords(!a.handle).get(key(s));
          if(path && path.length<j+1-i) {
            best=path.map(t=>a.handle ? make(Math.abs(t)===1?"A":"B",t,a.pair) :
              make(Math.abs(t)>2?"D":"H",t,Math.abs(t)%2?a.pair:other.pair));
            end=j;
          }
        }
        if(best) {
          work.splice(i,end+1-i,...best);
          rules.add("Braid relation");
          i+=best.length-1;
          changed=true;
        }
      }
      return changed;
    }
    // Every rewrite strictly decreases the ordered pair (number of
    // generators, number of elementary phases). No neutral rewrite loops.
    while(collect() || braid()) {}
    return {moves:work,rules:[...rules]};
  }
  const api=Object.freeze({reduce});
  if(typeof module!=="undefined") module.exports=api;
  else globalThis.Relations=api;
})();
