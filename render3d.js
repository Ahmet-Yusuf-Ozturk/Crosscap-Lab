// Orthographic 3D renderer for the orientable quotient. The surface and
// its depth buffer stay cached during playback. Only the path layer moves.
(function () {
  "use strict";
  const S = typeof module === "undefined" ? globalThis.Surface : require("./engine.js");
  const G = typeof module === "undefined" ? globalThis.Geometry3D : require("./geometry3d.js");
  const {abs,min,max,sin,cos,floor,ceil,sqrt,hypot,PI} = Math;
  const clamp = (v,a,b) => min(b,max(a,v));
  const defaults = Object.freeze({yaw:.47, elevation:.56, zoom:1, panX:0, panY:0});
  const subscript = s=>s.replace(/\d/g,n=>"₀₁₂₃₄₅₆₇₈₉"[n]);
  function projection(mesh,w,h,view) {
    const u=sin(view.yaw), v=cos(view.yaw);
    const c=cos(view.elevation), s=sin(view.elevation);
    const pos=mesh.positions;
    let top=-abs(s), bottom=abs(s);
    let extent=1;
    for(let i=0;i<pos.length;i+=3) {
      extent=max(extent,abs(v*pos[i]-u*pos[i+1]));
      const y=-s*(u*pos[i]+v*pos[i+1])-c*pos[i+2];
      top=min(top,y); bottom=max(bottom,y);
    }
    const scale=min(w*.435/extent,h*.815/max(1.06,bottom-top))*view.zoom;
    const ox=w*(.5+view.panX), oy=h*(.5+view.panY)-scale*(bottom+top)/2;
    function project(p) {
      const t=p.x*u+p.y*v;
      return {x:ox+scale*(p.x*v-p.y*u), y:oy-scale*(t*s+p.z*c), z:scale*(p.z*s-t*c)};
    }
    return {project,scale,u,v,s,c,ox,oy};
  }

  // Interpolate position, normal-based lighting and height across each
  // triangle. Depth is measured in screen pixel units towards the viewer.
  function raster(mesh,w,h,camera,pixels,shade) {
    const {u,v,s,c,scale,ox,oy}=camera;
    const {positions:P,normals:N,indices:I}=mesh;
    const depth=new Float32Array(w*h).fill(-Infinity);
    const verts=new Float32Array(P.length/3*5);
    for(let i=0,j=0;i<P.length;i+=3,j+=5) {
      const t=P[i]*u+P[i+1]*v, z=P[i+2];
      verts[j]=ox+scale*(P[i]*v-P[i+1]*u);
      verts[j+1]=oy-scale*(t*s+z*c);
      verts[j+2]=scale*(z*s-t*c);
      verts[j+3]=z;
      const x=N[i]*v-N[i+1]*u, y=N[i]*u+N[i+1]*v, nz=N[i+2];
      const dot=nz*s-y*c, face=dot<0 ? -1 : 1;
      const light=face*(-.43*x-.32*y+.84*nz);
      const spec=face*(-.42*x+.66*(s*y+c*nz)+.62*dot);
      const front=clamp(.17+.47*light+.19*abs(dot)+.1*face*nz+.095*(1-abs(dot))**4+
                        .18*max(0,spec)**26, .025,1);
      verts[j+4]=front;
    }
    // Work at the center of each pixel. Use either winding so both
    // sides are visible when the user orbits underneath the surface.
    for(let k=0;k<I.length;k+=3) {
      const a=I[k]*5,b=I[k+1]*5,d=I[k+2]*5;
      const ax=verts[a]-.5, ay=verts[a+1]-.5;
      const bx=verts[b]-.5, by=verts[b+1]-.5;
      const dx=verts[d]-.5, dy=verts[d+1]-.5;
      const l=max(0,ceil(min(ax,bx,dx))), r=min(w-1,floor(max(ax,bx,dx)));
      const top=max(0,ceil(min(ay,by,dy))), bottom=min(h-1,floor(max(ay,by,dy)));
      if (l>r || top>bottom) continue;
      const det=(bx-ax)*(dy-ay)-(by-ay)*(dx-ax);
      if (abs(det)<1e-9) continue;
      const ux=(dy-ay)/det, uy=(ax-dx)/det, vx=(ay-by)/det, vy=(bx-ax)/det;
      const az=verts[a+2], bz=verts[b+2]-az, dz=verts[d+2]-az;
      const ah=verts[a+3], bh=verts[b+3]-ah, dh=verts[d+3]-ah;
      const ac=verts[a+4], bc=verts[b+4]-ac, dc=verts[d+4]-ac;
      for(let y=top;y<=bottom;y++) {
        let m=(l-ax)*ux+(y-ay)*uy, n=(l-ax)*vx+(y-ay)*vy;
        for(let x=l,p=y*w+l;x<=r;x++,p++,m+=ux,n+=vx) {
          if(m< -1e-6 || n< -1e-6 || m+n>1.000001) continue;
          const z=az+m*bz+n*dz;
          if (depth[p]>z) continue;
          depth[p]=z;
          const height=ah+m*bh+n*dh;
          const shadow=shade ? shade[p*4+3]/255*max(0,1-abs(height)*10) : 0;
          const tone=clamp(ac+m*bc+n*dc-.52*shadow+.08*(.5-y/h)+.05*(.5-x/w),0,1);
          const index=p*4;
          pixels[index]=20+140*tone+86*tone*tone;
          pixels[index+1]=99+205*tone-47*tone*tone;
          pixels[index+2]=99+173*tone-26*tone*tone;
          pixels[index+3]=255;
        }
      }
    }
    return depth;
  }

  // Clip linework against the cached triangle mesh, splitting at changes
  // in visibility. Adjacent pixels allow for near-tangent samples.
  function strokes(ctx,lines,cache,style) {
    const {project,scale}=cache.camera,{depth,w,h,dpr}=cache;
    const visible=new Path2D(), obscured=new Path2D();
    const eps=max(2.5,scale*.005);
    function behind(a) {
      const x=floor(a.x), y=floor(a.y);
      if(x<0 || x>=w || y<0 || y>=h) return true;
      const k=y*w+x,z=a.z+eps;
      return depth[k]>z && depth[k-1]>z && depth[k+1]>z && depth[k-w]>z && depth[k+w]>z;
    }
    for(const line of lines) {
      if(line.length<2) continue;
      let p=project(line[0]), last=null;
      for(let i=1;i<line.length;i++){
        const q=project(line[i]), dx=q.x-p.x, dy=q.y-p.y, dz=q.z-p.z;
        const n=max(1,ceil(max(abs(dx),abs(dy))/(style.grid ? 5*dpr : 2*dpr)));
        for(let k=0;k<n;k++){
          const t=(k+.5)/n;
          const path=behind({x:p.x+t*dx,y:p.y+t*dy,z:p.z+t*dz}) ? obscured : visible;
          if (path!==last) path.moveTo(p.x+k*dx/n,p.y+k*dy/n);
          path.lineTo(p.x+(k+1)*dx/n,p.y+(k+1)*dy/n);
          last=path;
        }
        p=q;
      }
    }
    function stroke(path,color,width,dash=[]) {
      ctx.lineWidth=width*dpr;
      ctx.strokeStyle=color;
      ctx.setLineDash(dash.map(v=>v*dpr));
      ctx.stroke(path);
    }
    ctx.lineCap=style.grid?"butt":"round";
    ctx.lineJoin="round";
    if(style.xray) {
      stroke(obscured,"rgba(255,255,250,.8)",style.width+.9,[4,5]);
      stroke(obscured,"#ce5227",style.width*.68,[4,5]);
    }
    if(style.outline) stroke(visible,style.outline,style.width+2.7,style.dash);
    stroke(visible,style.color,style.width,style.dash);
    ctx.setLineDash([]);
  }
  function layer(w,h) {
    const canvas=document.createElement("canvas");
    canvas.width=w; canvas.height=h;
    return canvas;
  }
  function shadow(mesh,camera,w,h) {
    if(!mesh.handles.length || camera.s<.08) return null;
    const buffer=layer(w,h),ctx=buffer.getContext("2d");
    const shadow=layer(w,h),out=shadow.getContext("2d");
    ctx.lineCap="round";
    for(const handle of mesh.handles) {
      const [a,b]=handle.ends.map(camera.project);
      const size=handle.radius*camera.scale;
      ctx.lineWidth=2*size;
      ctx.strokeStyle="rgba(0,0,0,.5)";
      ctx.beginPath();
      ctx.moveTo(a.x,a.y);
      ctx.quadraticCurveTo((a.x+b.x)/2+.66*size,(a.y+b.y)/2-.55*size,b.x,b.y);
      ctx.stroke();
    }
    out.filter="blur("+max(1,camera.scale*.055)+"px)";
    out.drawImage(buffer,0,0);
    return out.getImageData(0,0,w,h).data;
  }
  function surface(mesh,view,w,h,dpr,showGrid,fast) {
    const base=layer(w,h), ctx=base.getContext("2d");
    const camera=projection(mesh,w,h,view);
    const image=ctx.createImageData(w,h);
    const depth=raster(mesh,w,h,camera,image.data,fast?null:shadow(mesh,camera,w,h));
    ctx.putImageData(image,0,0);
    const cache={w,h,dpr,camera,depth,base};
    if(showGrid) strokes(ctx,mesh.grid,cache,{color:"rgba(17,106,91,.31)",width:.75,grid:true});
    strokes(ctx,mesh.boundaries,cache,{color:"#225f57",width:1.65});
    return cache;
  }
  function circle(patch,r) {
    return S.series(256,t=>patch.toWorld(S.point(r*cos(S.TAU*t),r*sin(S.TAU*t))));
  }
  function movingMark(f,frame) {
    const i=frame.patch?.pair.indexOf(f.id) ?? -1;
    if (i<0 || f.type!=="puncture") return f;
    return frame.patch.toWorld(S.rotate(S.point(S.centers[i],0),frame.state.angle));
  }
  function drawInk(ctx,mesh,cache,frame,options) {
    const {labels,kind,original,source,support,xray}=options;
    const {patch,step}=frame,{w,h,dpr,camera,depth}=cache;
    const lift=lines=>lines.map(l=>mesh.path(l));
    const draw=(lines,style)=>strokes(ctx,lines,cache,style);
    const drawPoint=(p,r,color,border,width=1.9)=>{
      ctx.beginPath();
      ctx.arc(p.x,p.y,r*dpr,0,2*PI);
      ctx.fillStyle=color;
      ctx.fill();
      ctx.lineWidth=width*dpr;
      ctx.strokeStyle=border;
      ctx.stroke();
    };
    const label=(p,name,color,dx,dy,size=17)=>{
      if(!labels) return;
      ctx.font="italic "+size*dpr+"px Georgia, serif";
      ctx.textAlign="center";
      ctx.textBaseline="middle";
      ctx.strokeStyle="rgba(252,255,252,.94)";
      ctx.fillStyle=color; ctx.lineWidth=3.4*dpr;ctx.lineJoin="round";
      const x=clamp(p.x+dx*dpr,13*dpr,w-13*dpr),y=clamp(p.y+dy*dpr,12*dpr,h-12*dpr);
      ctx.strokeText(name,x,y);
      ctx.fillText(name,x,y);
    };
    if(support && patch) draw(lift(patch.support || [circle(patch,1)]),
      {color:"#285e9a",dash:[6,5],width:1.7});
    if(original && source) draw(lift(source),{color:"#486560",dash:[4,5],width:1.9});
    if(patch && step && (labels || frame.state.cut) && ["A","B","D","R"].includes(step.type)){
      const guide=patch.guide || [circle(patch,patch.cutRadius)];
      draw(lift(guide),{color:step.type==="D"?"#15655a":"#61409a",outline:"rgba(255,255,255,.72)",dash:[5,5],width:1.8});
    }
    if(labels) mesh.handles.forEach((handle,i)=>{
      const p=camera.project(handle.center);
      const dist=handle.radius*camera.scale/dpr;
      label(p,subscript("h"+(i+1)),"#593890",0,-dist-14);
    });
    for(const f of frame.features) {
      if(f.type==="handle" || mesh.closed && f.type==="boundary") continue;
      const center=movingMark(f,frame);
      const p=camera.project(f.type==="boundary" ? {...f,z:0} : mesh.lift(center));
      if(f.type==="puncture") {
        const hidden=depth[floor(p.y)*w+floor(p.x)]>p.z+3*dpr;
        if(hidden && !xray) continue;
        drawPoint(p,5,hidden?"#abc2bb":"#10443f","white");
        label(p,subscript(frame.labels?.[f.id]||f.id),"#153e3b",14,-12);
      } else label(p,subscript(f.id),"#1f5149",0,0);
    }
    const lines=lift(frame.lines);
    draw(lines,{color:"#ed4c20",width:(options.tidy?3.4:3.9)*(options.inkScale??1),outline:"rgba(255,253,243,.96)",xray});
    for(const [i,l] of lines.entries()) {
      if(l.length<2) continue;
      for(const end of [false,true]) {
        const j=end?l.length-1:0, p=camera.project(l[j]);
        if(!xray && depth[floor(p.y)*w+floor(p.x)]>p.z+3*dpr) continue;
        if(kind==="arc" && (end?i===lines.length-1:i===0)) {
          drawPoint(p,5.6,"#fffdf9","#ed4c20",2.6);
          const dx=p.x-camera.ox,dy=p.y-camera.oy,len=hypot(dx,dy)||1;
          label(p,end?"q":"p","#ae3618",18*dx/len,18*dy/len,19);
        } else if(frame.state.cut) {
          const adjacent=lines[(i+(end?1:lines.length-1))%lines.length];
          const q=end?adjacent[0]:adjacent.at(-1);
          if(q && hypot(l[j].x-q.x,l[j].y-q.y,l[j].z-q.z)>.0001)
            drawPoint(p,3.1,"#f6542b","white",1.3);
        }
      }
    }
  }
  function create(canvas) {
    const ctx=canvas.getContext("2d");
    let mesh,cache,layout,baseKey;
    function draw(features,frame,options={},view=defaults,fast=false) {
      view={...defaults,...view};
      if(layout!==features || !!mesh?.closed!==!!options.closed) {
        mesh=G.build(features,{closed:!!options.closed});
        for(const h of mesh.handles) h.ends=[h.id,h.mate].map(id=>({...features.find(f=>f.id===id),z:0}));
        layout=features;cache=null;
      }
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(!width || !height) return [];
      const dpr=fast ? 1 : min(2.5,max(1.6,window.devicePixelRatio||1),sqrt(3500000/(width*height)));
      const w=Math.round(width*dpr),h=Math.round(height*dpr);
      const nextKey=[w,h,options.mesh,view.yaw,view.elevation,view.zoom,view.panX,view.panY,fast].join("/");
      if(!cache || baseKey!==nextKey) {
        canvas.width=w; canvas.height=h;
        cache=surface(mesh,view,w,h,dpr,options.mesh,fast);
        baseKey=nextKey;
      }
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(cache.base,0,0);
      drawInk(ctx,mesh,cache,frame,options);
      return mesh.warnings;
    }
    return {draw};
  }
  const api={defaults,projection,raster,create,movingMark};
  if(typeof module!=="undefined") module.exports=api;
  else globalThis.Render3D=api;
})();
