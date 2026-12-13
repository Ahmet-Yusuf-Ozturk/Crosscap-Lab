// Continuous tightening of planar pieces, with fixed endpoints and rim
// identifications. The planner can decline a morph independently of the SDK.
(function () {
  "use strict";
  const S = typeof module === "undefined" ? globalThis.Surface : require("./engine.js");
  const D = typeof module === "undefined" ? globalThis.CrosscapLab : require("./disk.js");
  const { point, distance } = S;
  const { min, max, abs, sqrt, cos, sin } = Math;
  const mix = (a, b, t) => point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
  const side = (a, b, p) => (b.x-a.x)*(p.y-a.y) - (b.y-a.y)*(p.x-a.x);
  const total = lines => lines.reduce((n, line) => n + line.length, 0);
  const weight = (a, b, p) => {
    const x = b.x - a.x, y = b.y - a.y, d = x*x + y*y;
    return d ? max(0, min(1, ((p.x-a.x)*x + (p.y-a.y)*y) / d)) : 0;
  };
  const same = (a,b) => abs(a.x-b.x) < 1e-11 && abs(a.y-b.y) < 1e-11;
  const closed = line => same(line[0], line.at(-1));

  // Match corresponding visits to the vertical cuts and the chain joining
  // consecutive marks. Excursions through a cut and back need no anchor.
  // Never erase an excursion merely because it cancels in this word.
  function mesh(features, angle) {
    const c = cos(angle), s = sin(angle);
    const local = p => point(c*p.x+s*p.y, c*p.y-s*p.x);
    const marks = features.map(local).sort((a,b) => a.x-b.x);
    const gates = [];
    for (const p of marks) {
      gates.push([p,point(p.x,1)], [p,point(p.x,-1)]);
    }
    const row = [point(-1,0),...marks,point(1,0)];
    for (let i=1; i<row.length; i++) {
      if (row[i].x - row[i-1].x < 1e-7) return null;
      gates.push([row[i-1],row[i]]);
    }
    return {local,gates};
  }

  function visits(line, net, cyclic) {
    const start = net.local(line[0]), end = net.local(line.at(-1));
    let a = start;
    const hits = [];
    for (let i=1; i<line.length; i++) {
      const b = net.local(line[i]), events = [];
      for (let j=0; j<net.gates.length; j++) {
        const [p,q] = net.gates[j];
        // A rim point can lie on a gate to numerical precision. Pin the
        // endpoint itself and leave that gate out on both sides.
        if (!cyclic && (abs(side(p,q,start))<1e-9 || abs(side(p,q,end))<1e-9)) continue;
        const u = side(p,q,a), v = side(p,q,b);
        if ((u > 0) === (v > 0)) continue;
        const t = u/(u-v), crossing = mix(a,b,t);
        const along = p.x === q.x ? (crossing.y-p.y)/(q.y-p.y) : (crossing.x-p.x)/(q.x-p.x);
        if (along <= 1e-10 || along >= 1-1e-10) continue;
        if (!cyclic && (distance(crossing,start)<1e-7 || distance(crossing,end)<1e-7)) continue;
        events.push({key: v > 0 ? j+1 : -j-1, i, t, along});
      }
      if (events.length>1) events.sort((x,y) => x.t-y.t);
      for (const e of events) {
        if (hits.at(-1)?.key === -e.key) hits.pop();
        else hits.push(e);
      }
      a = b;
    }
    let lo = 0, hi = hits.length;
    if (cyclic) while (hi-lo > 1 && hits[lo].key === -hits[hi-1].key) { lo++; hi--; }
    return hits.slice(lo,hi);
  }

  function mark(line, events, pins, cyclic) {
    const result = [line[0]], anchors = [];
    let j = 0;
    for (let i=1; i<line.length; i++) {
      while (j<events.length && events[j].i===i) {
        const p = mix(line[i-1],line[i],events[j++].t);
        if (!same(result.at(-1),p)) result.push(p);
        anchors.push(result.length-1);
      }
      if (!same(result.at(-1),line[i])) result.push(line[i]);
    }
    if (cyclic) {
      result[result.length-1] = result[0];
      for (const i of anchors) pins.add(result[i]);
      return {line: result, anchors};
    }
    for (const i of [0,...anchors,result.length-1]) pins.add(result[i]);
    return {line: result, anchors};
  }
  function cycle(line, first) {
    return line.slice(first,-1).concat(line.slice(0, first+1));
  }
  function match(source, target, net, cyclic) {
    const pins = new Set(), left = [], right = [];
    for (let i=0; i<source.length; i++) {
      let x = visits(source[i],net,cyclic), y = visits(target[i],net,cyclic);
      if (x.length !== y.length || x.length > 400) return null;
      if (!cyclic) {
        if (!x.every((e,j) => e.key===y[j].key)) return null;
        // Cancelling an excursion can reverse which surviving crossings
        // lie closest to the end of a gate. Pinning both forces a crossing
        // in the linear bridge. Leave those visits free to slide instead.
        const free=new Set();
        for (let j=0;j<x.length;j++) for (let k=0;k<j;k++) {
          if (abs(x[j].key)===abs(x[k].key) && (x[j].along-x[k].along)*(y[j].along-y[k].along)<0) {
            free.add(j); free.add(k);
          }
        }
        x=x.filter((_,j)=>!free.has(j));
        y=y.filter((_,j)=>!free.has(j));
      }
      const a = mark(source[i],x,pins,cyclic), b = mark(target[i],y,pins,cyclic);
      if (!cyclic) {
        left.push(a.line);
        right.push(b.line);
        continue;
      }
      let first = -1, score = Infinity;
      if (x.length) {
        for (let k=0; k<x.length; k++) {
          if (!x.every((e,j) => e.key===y[(j+k)%y.length].key)) continue;
          let cost = 0;
          for (let j=0; j<x.length; j++)
            cost += distance(a.line[a.anchors[j]], b.line[b.anchors[(j+k)%y.length]]);
          if (cost < score) { score = cost; first = b.anchors[k]; }
        }
      } else {
        for (let j=0; j<b.line.length-1; j++) {
          const cost = distance(a.line[0],b.line[j]);
          if (cost < score) { score = cost; first = j; }
        }
      }
      if (first < 0) return null;
      left.push(cycle(a.line, a.anchors[0] || 0));
      right.push(cycle(b.line, first));
      pins.add(left[0][0]); pins.add(right[0][0]);
    }
    return {left,right,pins};
  }

  function inTriangle(a,b,c,p) {
    if (p.x<min(a.x,b.x,c.x) || p.x>max(a.x,b.x,c.x) ||
        p.y<min(a.y,b.y,c.y) || p.y>max(a.y,b.y,c.y)) return false;
    const u=side(a,b,p), v=side(b,c,p), w=side(c,a,p);
    return min(u,v,w)>=0 || max(u,v,w)<=0;
  }
  function clear(a,b,c,features) {
    for (const p of features) {
      const r = p.r;
      if (p.x+r<min(a.x,b.x,c.x) || p.x-r>max(a.x,b.x,c.x) ||
          p.y+r<min(a.y,b.y,c.y) || p.y-r>max(a.y,b.y,c.y)) continue;
      if (!r && (same(a,p) || same(b,p) || same(c,p))) continue;
      if (inTriangle(a,b,c,p)) return false;
      if (r && (distance(mix(a,b,weight(a,b,p)),p)<r-1e-9 ||
          distance(mix(b,c,weight(b,c,p)),p)<r-1e-9 ||
          distance(mix(c,a,weight(c,a,p)),p)<r-1e-9)) return false;
    }
    return true;
  }

  // Playback only needs vertex displacements. Keep the spatial index
  // and its edge records out of the cached animation closure.
  function moving(lines,shifts) {
    return t=>lines.map(line=>line.map(p=>shifts.has(p) ? mix(p,shifts.get(p),t) : p));
  }
  // A vertex may slide to the chord across an empty triangle. Check the
  // complete swept region against the rest of the path and all marked
  // disks. Moving nonconsecutive vertices this way leaves each chord's
  // endpoints fixed. Neighboring sweeps can share an endpoint.
  function simplify(lines, pins, features, limit, budget, foldsOnly=false) {
    // A projected braid may have thousands of edges at one x-coordinate.
    // Index both axes for dense stages. Keep long edges separate to bound
    // the memory occupied by a single diagonal edge.
    const dense = total(lines)>1400;
    const bins = new Array(dense ? 65536 : 256), long = [];
    let scan=0;
    const bin = x => max(0,min(255,Math.floor(128*(x+1))));
    const row = y => dense ? bin(y)*256 : 0;
    for (const l of lines) for (let i=1; i<l.length; i++) {
      const a=l[i-1], b=l[i];
      const e={a,b,l:min(a.x,b.x),r:max(a.x,b.x),v:min(a.y,b.y),t:max(a.y,b.y),seen:0};
      const left=bin(e.l), right=bin(e.r), bottom=row(e.v), top=row(e.t);
      if ((right-left+1)*(1+(top-bottom)/256)>64) long.push(e);
      else for (let y=bottom; y<=top; y+=256) for (let x=left; x<=right; x++)
        (bins[x+y] ??= []).push(e);
    }
    function empty(a,b,c) {
      const l=min(a.x,b.x,c.x), r=max(a.x,b.x,c.x), v=min(a.y,b.y,c.y), t=max(a.y,b.y,c.y);
      if (!clear(a,b,c,features)) return false;
      scan++;
      function vacant(bin) {
        if (!bin) return true;
        for (const e of bin) {
          if (e.seen===scan) continue;
          e.seen=scan;
          if (--budget.tests < 0) throw budget;
          if (e.l>r || e.r<l || e.t<v || e.v>t || e.a===b || e.b===b) continue;
          if (e.a!==a && e.a!==c && inTriangle(a,b,c,e.a)) return false;
          if (e.b!==a && e.b!==c && inTriangle(a,b,c,e.b)) return false;
          if (e.a!==c && e.b!==a && side(a,c,e.a)*side(a,c,e.b)<=0 &&
              side(e.a,e.b,a)*side(e.a,e.b,c)<=0) return false;
        }
        return true;
      }
      const left=bin(l), right=bin(r), bottom=row(v), top=row(t);
      for (let y=bottom; y<=top; y+=256) for (let x=left; x<=right; x++)
        if (!vacant(bins[x+y])) return false;
      return vacant(long);
    }
    const shifts = new Map();
    let amount = 0;
    const next = lines.map(line => {
      let last = -2;
      const keep = [line[0]];
      for (let i=1; i<line.length-1; i++) {
        const a=line[i-1], b=line[i], c=line[i+1];
        const k = weight(a,c,b), q = mix(a,c,max(.01,min(.99,k)));
        const delta = distance(b,q);
        if (last===i-1 || pins.has(b) || delta>limit || same(a,c) ||
            (foldsOnly && distance(a,b)+distance(b,c)<1.07*distance(a,c)) ||
            (line[0]===line.at(-1) && keep.length+line.length-i<=4) || !empty(a,b,c)) {
          keep.push(b); continue;
        }
        shifts.set(b,q);
        amount = max(amount,delta);
        last = i;
      }
      keep.push(line.at(-1));
      return keep;
    });
    return {next,amount,count:shifts.size,frame:moving(lines,shifts)};
  }

  // Add vertices on existing edges, with no shape change. Between each
  // pair of corresponding cut visits, merge both lists of length fractions.
  function interval(line, i, j) {
    const sums=[0];
    for (let k=i+1; k<=j; k++) sums.push(sums.at(-1)+distance(line[k-1],line[k]));
    for (let k=1; k<sums.length; k++) sums[k] /= sums.at(-1);
    let q=1;
    function at(t) {
      while (q<sums.length-1 && sums[q]<t) q++;
      return mix(line[i+q-1],line[i+q], (t-sums[q-1])/(sums[q]-sums[q-1]) || 0);
    }
    return {sums,at};
  }
  function align(a,b,pins) {
    const result=[{a:a[0],b:b[0]}];
    let i=0, j=0;
    while (i<a.length-1 && j<b.length-1) {
      let k=i+1, l=j+1;
      while (k<a.length-1 && !pins.has(a[k])) k++;
      while (l<b.length-1 && !pins.has(b[l])) l++;
      const x=interval(a,i,k), y=interval(b,j,l);
      let prev=0;
      for (const u of [...x.sums,...y.sums].sort((s,t)=>s-t)) {
        if (u-prev<1e-11 || 1-u<1e-11) continue;
        result.push({a:x.at(u), b:y.at(u)});
        prev=u;
      }
      result.push({a:a[k],b:b[l]});
      i=k; j=l;
    }
    if (i<a.length-1 || j<b.length-1) return null;
    if (a[0]===a.at(-1) && b[0]===b.at(-1)) result[result.length-1]=result[0];
    return result;
  }

  // During linear motion, a vertex can meet an edge only when their
  // signed area vanishes. That area is quadratic in time. Test all roots,
  // including the collinear case, rather than sampling a few frames.
  function contact(a,b,p) {
    if (p===a || p===b) return false;
    const x=b.a.x-a.a.x, y=b.a.y-a.a.y, u=p.a.x-a.a.x, v=p.a.y-a.a.y;
    const dx=b.b.x-a.b.x-x, dy=b.b.y-a.b.y-y;
    const du=p.b.x-a.b.x-u, dv=p.b.y-a.b.y-v;
    const A=dx*dv-dy*du, B=x*dv+dx*v-y*du-dy*u, C=x*v-y*u;
    const dot = t => (u+du*t)*(u-x+(du-dx)*t) + (v+dv*t)*(v-y+(dv-dy)*t);
    const meets = t => t>=-1e-10 && t<=1+1e-10 && dot(max(0,min(1,t))) <= 0;
    if (abs(A)<1e-16) {
      if (abs(B)>1e-16) return meets(-C/B);
      if (abs(C)>1e-16) return false;
      const q = du*(du-dx) + dv*(dv-dy);
      return meets(0) || meets(1) || (q>0 && meets((q+dot(0)-dot(1))/(2*q)));
    }
    const disc=B*B-4*A*C;
    if (disc<0) return false;
    const q=-0.5*(B+(B<0 ? -1 : 1)*sqrt(disc));
    return q ? meets(q/A) || meets(C/q) : meets(-B/(2*A));
  }
  function bridge(left,right,pins,features,budget) {
    const pairs=left.map((l,i)=>align(l,right[i],pins));
    if (pairs.some(l=>!l)) return null;
    const edges=[];
    let amount=0;
    for (const line of pairs) for (let i=1; i<line.length; i++) {
      const a=line[i-1], b=line[i];
      const {a:p,b:P}=a, {a:q,b:Q}=b;
      // Every position of this edge lies in the hull of its four endpoints.
      if (!clear(p,q,P,features) || !clear(p,q,Q,features) ||
          !clear(P,Q,q,features) || !clear(P,Q,p,features)) return null;
      edges.push({a,b,l:min(p.x,q.x,P.x,Q.x),r:max(p.x,q.x,P.x,Q.x),
        v:min(p.y,q.y,P.y,Q.y),t:max(p.y,q.y,P.y,Q.y)});
      amount=max(amount,distance(p,P),distance(q,Q));
    }
    edges.sort((x,y)=>x.l-y.l);
    for (let i=0; i<edges.length; i++) {
      const {a,b,r,v,t}=edges[i];
      for (let j=i+1;j<edges.length && edges[j].l<=r;j++) {
        if (--budget.tests < 0) throw budget;
        const e=edges[j], c=e.a, d=e.b;
        if (e.v>t || e.t<v) continue;
        if (contact(a,b,c) || contact(a,b,d) || contact(c,d,a) || contact(c,d,b)) return null;
      }
    }
    return {amount, frame:t=>pairs.map(line=>line.map(({a,b})=>mix(a,b,t)))};
  }

  function connect(matched, features, budget) {
    const {pins}=matched;
    let {left,right}=matched;
    const before=[], after=[];
    let limit=.00025, tried=Infinity, unfold=true;
    for (let i=0; i<64; i++) {
      const size=total(left)+total(right);
      if (size<760 && size<tried) {
        const motion=bridge(left,right,pins,features,budget);
        if (motion) {
          // Allow time for the whole strand to settle, even when it took
          // many local moves at a single fold to free the path.
          const prior=before.reduce((n,s)=>n+s.amount,0);
          const tail=after.reduce((n,s)=>n+s.amount,0);
          if (motion.amount>1e-4) motion.amount=max(motion.amount,1.25*prior-tail);
          return [...before,motion,...after.reverse()];
        }
        tried=size;
      }
      // Once the fine tessellation has been thinned, preserve gentle bends.
      // Shorten the tight folds first so the whole path needn't pass
      // through a coarse polygon before it can reach its smooth target.
      if (i>40) unfold=false;
      const foldsOnly=unfold && total(left)<200;
      const a=simplify(left,pins,features,limit,budget,foldsOnly);
      if (a.count) {
        before.push(a);
        left=a.next;
      } else if (foldsOnly && limit>=2) unfold=false;
      if (total(right)>350 || (!foldsOnly && (!a.count || i>12))) {
        const b=simplify(right,pins,features,limit,budget);
        if (b.count) {
          after.push({amount:b.amount,frame:t=>b.frame(1-t)});
          right=b.next;
        } else if (!a.count && limit>=2) return null;
      }
      limit=min(2,limit*2);
    }
    return null;
  }

  function normalize(features, lines, kind) {
    const joined = D.sew(features,lines);
    if (kind==="curve" && joined.length>1 && same(joined[0][0],joined.at(-1).at(-1))) {
      joined[0] = joined.pop().slice(0,-1).concat(joined[0]);
    }
    return joined.map(line => {
      const out=[line[0]];
      // Bisection around a seam can leave a run of near-duplicate
      // samples on the rim after sewing. Keep the exact rim hit.
      const nearRim=p=>features.some(f=>f.r && abs(distance(p,f)-f.r)<1e-9);
      const head=nearRim(line[0]) ? 1e-7 : 1e-9;
      const tail=nearRim(line.at(-1)) ? 1e-7 : 1e-9;
      for (let i=1;i<line.length-1;i++) if (distance(out.at(-1),line[i])>(out.length===1 ? head : 1e-9)) out.push(line[i]);
      while (out.length>1 && distance(out.at(-1),line.at(-1))<=tail) out.pop();
      if (distance(out.at(-1),line.at(-1))>1e-9) out.push(line.at(-1));
      return out;
    });
  }

  function motion(stages,rawLines,targetLines) {
    const duration=stages.reduce((n,s)=>n+s.amount,0);
    return t=>{
      if (!(t>0)) return rawLines;
      if (t>=1) return targetLines;
      let time=duration*t;
      for (const s of stages) {
        if (time<s.amount) return s.frame(time/s.amount);
        time-=s.amount;
      }
      return targetLines;
    };
  }

  // A global lane arrangement may not fit in a narrow passage. Retain
  // the local moves whose complete sweeps are clear, pinning seam hits
  // and endpoints throughout. No straight interpolation of untested
  // vertices is needed even when the work budget expires.
  function shorten(features,rawLines,kind) {
    const budget={tests:8000000}, stages=[], pins=new Set();
    let lines=normalize(features,rawLines,kind);
    if (D.validate(kind,lines,features) || !D.simple(lines)) return null;
    for (const line of lines) {
      if (same(line[0],line.at(-1))) line[line.length-1]=line[0];
      pins.add(line[0]); pins.add(line.at(-1));
    }
    try {
      for (let i=0; i<18; i++) {
        const pass=simplify(lines,pins,features,min(.06,.00025*2**i),budget);
        if (!pass.count) {
          if (i>=8) break;
          continue;
        }
        stages.push(pass);
        lines=pass.next;
      }
    } catch(err) { if (err!==budget) throw err; }
    if (!stages.length || D.validate(kind,lines,features)) return null;
    return {lines,interpolate:motion(stages,rawLines,lines)};
  }
  function plan(features, rawLines, targetLines, kind) {
    const budget={tests:6000000};
    try {
      if (!rawLines.length || !targetLines.length || rawLines.some(l=>!l.length) ||
          targetLines.some(l=>!l.length) || (total(rawLines)+total(targetLines))*max(1,features.length)>400000) return null;
      const source=normalize(features,rawLines,kind), target=normalize(features,targetLines,kind);
      // Connecting two global layouts becomes expensive when hundreds
      // of strands move together. Use the local shortening path instead.
      if (total(source)>24000 && total(target)>4000) return null;
      if (source.length!==target.length || [...source,...target].some(l=>l.length<2)) return null;
      if (D.validate(kind,source,features) || D.validate(kind,target,features)) return null;
      const cyclic=kind==="curve" && source.length===1 && closed(source[0]) && closed(target[0]);
      if (kind==="curve" && !cyclic && source.length>1) {
        const start=target.findIndex(line=>distance(line[0],source[0][0])<1e-7);
        if (start>0) target.push(...target.splice(0,start));
      }
      if (!cyclic && source.some((line,i)=>distance(line[0],target[i][0])>1e-7 ||
          distance(line.at(-1),target[i].at(-1))>1e-7)) return null;
      for (const angle of [0,.163,-.243,.552,1.081,-.904]) {
        const net=mesh(features,angle);
        if (!net) continue;
        const aligned=match(source,target,net,cyclic);
        if (!aligned) continue;
        const stages=connect(aligned,features,budget);
        if (stages) return motion(stages,rawLines,targetLines);
        if (total(source)>12000) return null;
      }
      return null;
    } catch (err) {
      if (err === budget || err instanceof RangeError) return null;
      throw err;
    }
  }
  const api={plan,shorten};
  if (typeof module!=="undefined") module.exports=api;
  else globalThis.Morph=api;
})();
