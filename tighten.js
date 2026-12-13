// Display representatives in a disk cut into convex cells. Each obstacle
// center is a vertex of the subdivision, including the two ends of a handle.
// Keep all seam hits and true endpoints fixed in the common disk.
(function () {
  "use strict";
  const S = typeof module === "undefined" ? globalThis.Surface : require("./engine.js");
  const Pen = typeof module === "undefined" ? globalThis.Pen : require("./draw.js");
  const D = typeof module === "undefined" ? globalThis.CrosscapLab : require("./disk.js");
  const {distance, point} = S;
  const {abs, min, max, sqrt} = Math;
  const lerp = (a,b,t) => point(a.x + t*(b.x-a.x), a.y + t*(b.y-a.y));
  function length(lines) {
    let s = 0;
    for (const l of lines) for (let i = 1; i < l.length; i++) s += distance(l[i-1],l[i]);
    return s;
  }
  // Project in a direction separating all marked centers. The vertical
  // cuts together with the chain joining successive centers form cells.
  // Each cell is an intersection of the disk and three half planes.
  function cells(features, lines, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const local = p => point(c*p.x+s*p.y, -s*p.x+c*p.y);
    const world = p => point(c*p.x-s*p.y, s*p.x+c*p.y);
    const marks = features.map(f => ({...local(f),r:f.r})).sort((a,b) => a.x-b.x);
    for (let j=1;j<marks.length;j++) if (marks[j].x-marks[j-1].x < .008) return null;
    const nodes = [point(-1,0),...marks,point(1,0)];
    const gates = [];
    function gate(a,b) {
      const d = distance(a,b), left = (a.r || 0)/d, right = (b.r || 0)/d;
      gates.push({a,b,dx:b.x-a.x,dy:b.y-a.y,id:gates.length,left,right,visits:[]});
    }
    for (const m of marks) {
      const h = sqrt(max(0,1-m.x*m.x));
      gate(m,point(m.x,h));
      gate(m,point(m.x,-h));
    }
    for (let i=1;i<nodes.length;i++) gate(nodes[i-1],nodes[i]);
    for (const l of lines) for (const end of [l[0], l.at(-1)]) {
      const p = local(end);
      if (marks.some(m => abs(p.x-m.x)<1e-6) || abs(p.x) > 1-1e-8) return null;
    }
    return {local,world,gates};
  }

  // A letter is an oriented gate crossing. Delete only adjacent inverse
  // letters, i.e. excursions that return through the same edge of a cell.
  function itinerary(line, mesh, closed) {
    let p = mesh.local(line[0]);
    const stack = [];
    for (let i=1;i<line.length;i++) {
      const q = mesh.local(line[i]), events = [];
      for (const g of mesh.gates) {
        const l = (p.x-g.a.x)*g.dy-(p.y-g.a.y)*g.dx;
        const r = (q.x-g.a.x)*g.dy-(q.y-g.a.y)*g.dx;
        if ((l>0) === (r>0)) continue;
        const at = l/(l-r);
        const hit = lerp(p,q,at);
        const u = g.dx ? (hit.x-g.a.x)/g.dx : (hit.y-g.a.y)/g.dy;
        if (u < 0 || u > 1) continue;
        if (u < 1e-9 || u > 1-1e-9) return null;
        events.push({gate:g,at,u,sign:r>0 ? 1 : -1});
      }
      if (events.length>1) events.sort((a,b)=>a.at-b.at);
      for (const e of events) {
        if (stack.at(-1)?.gate === e.gate && stack.at(-1).sign !== e.sign) stack.pop();
        else stack.push(e);
      }
      p = q;
    }
    let a = 0, b = stack.length;
    if (closed) while (b-a>1 && stack[a].gate===stack[b-1].gate && stack[a].sign!==stack[b-1].sign) {
      a++; b--;
    }
    return stack.slice(a,b);
  }
  function sameWord(a,b,closed) {
    if (!a || !b || a.length!==b.length) return false;
    const key = e => (e.gate.id+1)*e.sign;
    const x = a.map(key).join(",") + ",", y = b.map(key).join(",") + ",";
    return closed ? (","+y+y).includes(","+x) : x===y;
  }
  // Removing a detour can change which visit to a gate survives. Sorting
  // those survivors by their original coordinates can interleave parallel
  // strands. For a disk arc with endpoints on the outer circle, look into
  // the same adjacent cell from each visit. Order their exits around its
  // perimeter, walking into the next cell while their exits agree.
  function laneOrder(word,mesh,line) {
    const endpoints = [mesh.local(line[0]),mesh.local(line.at(-1))];
    const centers=mesh.gates.map(g=>lerp(g.a,g.b,.5));
    word.forEach((e,i)=>e.index=i);
    return (x,y)=>{
      const dx=-x.sign, dy=-y.sign;
      let i=x.index, j=y.index;
      for (;;) {
        const entry=word[i], center=centers[entry.gate.id];
        i+=dx; j+=dy;
        const a=word[i], b=word[j];
        if (a && b && a.gate===b.gate) continue;
        const p=a ? centers[a.gate.id] : endpoints[Number(dx>0)];
        const q=b ? centers[b.gate.id] : endpoints[Number(dy>0)];
        const turn=(p.x-center.x)*(q.y-center.y)-(p.y-center.y)*(q.x-center.x);
        return turn || x.u-y.u;
      }
    };
  }
  function smooth(line,closed,t) {
    const result = closed ? [] : [line[0]];
    for (let i=1;i<line.length;i++) {
      result.push(lerp(line[i-1],line[i],t), lerp(line[i-1],line[i],1-t));
    }
    result.push(closed ? result[0] : line.at(-1));
    return result;
  }
  // Reject even tangencies between non-neighboring output edges. A
  // self-intersecting input is kept as drawn if no simple layout is found.
  const simple=D.simple;
  // A narrow gap may leave no room for evenly spaced lanes. In that case
  // keep bends of the actual path, starting with its most distant points
  // from a chord. The same word, simplicity and obstacle checks apply.
  function simplify(line, tolerance) {
    const todo = [[0,line.length-1]], result = [line[0]];
    while (todo.length) {
      const [i,j] = todo.pop();
      const a=line[i], b=line[j], dx=b.x-a.x, dy=b.y-a.y;
      const den=dx*dx+dy*dy;
      let best=tolerance*tolerance, split;
      for (let k=i+1;k<j;k++) {
        const x=line[k].x-a.x, y=line[k].y-a.y;
        const t=den ? max(0,min(1,(dx*x+dy*y)/den)) : 0;
        const sq=(x-t*dx)**2+(y-t*dy)**2;
        if (sq>best) { best=sq; split=k; }
      }
      if (split) todo.push([split,j],[i,split]);
      else result.push(b);
      if (result.length+todo.length>300) return null;
    }
    return result;
  }
  function arrange(features, lines, kind) {
    const before = length(lines);
    const original = {lines,before,after:before,changed:false};
    if (!features.length || !lines.length || lines.some(l=>l.length<2) ||
        lines.reduce((n,l)=>n+l.length,0)*features.length > 800000) return original;
    // Refinement at a seam can leave the two computed hits slightly
    // apart. Use the same identification as the next mapping class.
    try { lines=D.sew(features,lines); }
    catch (e) { if (e instanceof RangeError) return original; throw e; }
    if (lines.some(l=>l.length<2)) return original;
    const closed = kind==="curve" && lines.length===1 && distance(lines[0][0],lines[0].at(-1))<1e-9;
    // A ray is undefined at its own puncture. Keep the short endpoint
    // segment there and read the word on the remaining path.
    const ideal = p => kind==="arc" && features.some(f=>!f.r && distance(p,f)<1e-9);
    const start=lines[0][0], end=lines.at(-1).at(-1);
    const head=ideal(start), tail=ideal(end);
    if (head) lines[0].shift();
    if (tail) lines.at(-1).pop();
    if (lines.some(l=>l.length<2)) return original;
    let fallback;
    const rotations = [0,.163,-.243,.552,1.081,-.904];
    for (const angle of rotations) {
      const mesh = cells(features,lines,angle);
      if (!mesh) continue;
      const words = lines.map(l=>itinerary(l,mesh,closed));
      if (words.some(w=>!w) || (closed && !words[0].length)) continue;
      let count = 0;
      for (const word of words) for (const e of word) { e.gate.visits.push(e); count++; }
      const ordered=kind==="arc" && lines.length===1 &&
        S.radius(start)>1-1e-9 && S.radius(end)>1-1e-9 && features.every(f=>!f.r);
      // A three-puncture braid can have over a thousand gate visits but
      // still admit a much smaller stationary representative. Keep the
      // separate, stricter limit for computing a continuous slide.
      if (count>(ordered && features.length===3 ? 1200 : 600)) return original;
      const order=ordered ? laneOrder(words[0],mesh,lines[0]) : (x,y)=>x.u-y.u;
      for (const gate of mesh.gates) {
        const {a,b,left,right,visits} = gate;
        visits.sort(order);
        visits.forEach((e,i) => {
          const t=left+(1-left-right)*(i+1)/(visits.length+1);
          e.p=mesh.world(lerp(a,b,t));
        });
      }
      const poly = words.map((word,i) => {
        const points=word.map(e=>e.p);
        return closed ? [...points,points[0]] : [lines[i][0], ...points, lines[i].at(-1)];
      });
      function check(candidate) {
        if (!words.every((w,i)=>sameWord(w,itinerary(candidate[i],mesh,closed),closed))) return;
        if (head) candidate[0].unshift(start);
        if (tail) candidate.at(-1).push(end);
        const after=length(candidate);
        if (after>=before-1e-5 || Pen.validate(kind,candidate,features) || !simple(candidate)) return;
        return {lines:candidate,before,after,changed:true};
      }
      // Use the transverse order from the unrounded curve. Recheck
      // every edge crossing after rounding the corners.
      for (const t of [.25,.16,.08,0]) {
        let candidate=poly;
        if (t) for (let j=0;j<4;j++) candidate=candidate.map(l=>smooth(l,closed,j ? .25 : t));
        const ready=check(candidate);
        if (ready) return ready;
      }
      fallback ??= check;
    }
    if (fallback) for (const tolerance of [.055,.024,.009]) {
      let candidate=lines.map(line=>simplify(line,tolerance));
      if (candidate.some(l=>!l || l.length<(closed ? 4 : 2)) ||
          candidate.reduce((n,l)=>n+l.length,0)>360) continue;
      for (let j=0;j<3;j++) candidate=candidate.map(l=>smooth(l,closed,.25));
      const ready=fallback(candidate);
      if (ready) return ready;
    }
    return original;
  }
  // Fair the moving, exterior strands of a puncture twist while the cut is
  // open. Sample by arc length so adaptive refinement cannot pin a corner.
  // Keep both lips fixed, including their current angular displacement.
  function fairCut(frame, lines) {
    const {patch,features,step,state}=frame;
    if (step?.type!=="D" || !state.cut || features.some(f=>f.type!=="puncture") ||
        features.length>12 || lines.length>10 || length(lines)>20) return lines;
    const gap = p=>S.radius(patch.toLocal(p))-patch.cutRadius;
    const outside = p=>gap(p)>0;
    const exterior=lines.map(l=>{
      if (l.length<4 || !outside(l[Math.floor(l.length/2)])) return null;
      const total=length([l]), n=Math.ceil(total/.015);
      if (n<8) return null;
      const spacing=total/n;
      let a=l[0], d=0;
      const samples=[a];
      for (const b of l.slice(1)) {
        const size=distance(a,b);
        while (samples.length<n && samples.length*spacing<=d+size && size>0)
          samples.push(lerp(a,b,(samples.length*spacing-d)/size));
        d+=size; a=b;
      }
      samples.push(l.at(-1));
      return {samples,n,spacing};
    });
    const result=lines.map((l,j)=>{
      if (!exterior[j]) return l;
      const {samples,n,spacing}=exterior[j];
      let rounded=samples;
      // Remove wide folds first, then round small corners. A convex
      // average across a bend can enter the cut, so taper that movement
      // near the lip. This also preserves spacing on adjacent strands.
      const ramp=min(1,8*state.progress);
      // A nearby parallel strand needs space. Limit displacement in
      // proportion to its separation before applying the final checks.
      const limits=samples.map((p,i)=>{
        let nearest=.5**2;
        for (const other of exterior) if (other) {
          for(let k=0;k<other.samples.length;k++){
            if (other===exterior[j] && abs(i-k)<29) continue;
            const q=other.samples[k];
            nearest=min(nearest,(q.x-p.x)**2+(q.y-p.y)**2);
          }
        }
        const clearance=min(...features.map(f=>distance(f,p)));
        return min(.36*sqrt(nearest),.7*max(0,clearance-spacing));
      });
      const margin=samples.map(p=>min(.04,gap(p)*.65));
      for (const stride of [16,12,10,8,6,4,3,2,1,1]) {
        rounded=rounded.map((p,i)=>{
          const k=min(i,n-i,stride);
          if (!k) return p;
          const target=lerp(rounded[i-k],rounded[i+k],.5);
          let q=lerp(p,target,.5*ramp);
          const shift=distance(q,samples[i]);
          if (shift>limits[i]) q=lerp(samples[i],q,limits[i]/shift);
          const remaining=gap(q)-margin[i];
          if (remaining>=0) return q;
          const room=max(0,gap(p)-margin[i]);
          return lerp(p,q,room/(room-remaining));
        });
      }
      // The displacement bound itself can introduce corners at its
      // active endpoints. Relax them before testing the entire strand.
      const weights=rounded.map(p=>.5*ramp*max(0,min(1,(gap(p)-.01)/.04)));
      for (let pass=0;pass<8;pass++) {
        rounded=rounded.map((p,i)=>i===0||i===n ? p :
          lerp(p,lerp(rounded[i-1],rounded[i+1],.5),weights[i]));
      }
      // A disk around each sample contains the old and new subarcs,
      // as well as the straight homotopy between them. Exclude all marks.
      const shift=rounded.map((p,i)=>distance(p,samples[i]));
      for (let i=1;i<=n;i++) {
        const reach=spacing+max(shift[i-1],shift[i])+1e-8;
        if (features.some(f=>distance(f,samples[i-1])<=reach)) return l;
        const left=rounded[i-1], right=rounded[i];
        if (i<n && !outside(right)) return l;
        for (const t of [.25,.5,.75]) if (!outside(lerp(left,right,t))) return l;
      }
      return length([rounded])<n*spacing ? rounded : l;
    });
    return result.some((l,i)=>l!==lines[i]) && result.reduce((n,l)=>n+l.length,0)<10000 &&
      simple(result) ? result : lines;
  }
  // Keep the mathematical plan authoritative. Only completed operations
  // are eligible for re-layout. A cut preview follows the previous arranged
  // input through the same local map.
  function view(plan, features, moves, kind) {
    features=features.map(f=>({...f}));
    moves=moves.map(m=>({...m,pair:m.pair.slice()}));
    const cache = new Map();
    let initial;
    function settled(i, frame) {
      if (!cache.has(i)) {
        const raw = (frame || plan.frame(i)).lines;
        initial ??= plan.frame(0).lines;
        const unchanged=raw.length===initial.length && raw.every((l,j)=>
          l.length===initial[j].length && l.every((p,k)=>distance(p,initial[j][k])<1e-10));
        let result = unchanged ? {lines:raw,changed:false} : arrange(features, raw, kind);
        if (result.changed) {
          const a = D.coordinates(features,raw,kind), b = D.coordinates(features,result.lines,kind);
          if (JSON.stringify(a)!==JSON.stringify(b)) result={lines:raw,changed:false};
        }
        cache.set(i,result);
      }
      return cache.get(i);
    }
    return function display(t=plan.duration) {
      t=min(plan.duration,max(0,t));
      const frame = plan.frame(t);
      if (!(t>0)) return frame;
      let i = Math.floor(t);
      const index = plan.steps[i]?.index, move=moves[index];
      // A slide is a single move even though it has two phases.
      while (i && plan.steps[i-1].index===index) i--;
      if (i) {
        const prior=settled(i,t===i ? frame : null);
        if (prior.changed && i===t)
          return {...frame,lines:prior.lines,tidy:true,shorter:1-prior.after/prior.before};
        if (prior.changed && move && !prior.failed) {
          try {
            prior.continuation ??= D.compile(features,[move],{kind,pieces:prior.lines});
            const lines=prior.continuation.frame(t-i).lines;
            return {...frame,lines:fairCut(frame,lines),tidy:true};
          } catch (err) {
            // A numerical limit on a secondary rendering must not prevent
            // inspection of an otherwise valid, fully computed raw frame.
            if (!(err instanceof RangeError)) throw err;
            prior.failed=true;
          }
        }
      }
      const lines=fairCut(frame,frame.lines);
      return lines===frame.lines ? frame : {...frame,lines,tidy:true};
    };
  }
  const api = {arrange, length, view};
  if (typeof module !== "undefined") module.exports=api;
  else globalThis.Tighten=api;
})();
