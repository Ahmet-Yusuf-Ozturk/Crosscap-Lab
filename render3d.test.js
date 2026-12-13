const test=require("node:test");
const assert=require("node:assert/strict");
const S=require("./engine.js"),D=require("./disk.js");
const Geometry=require("./geometry3d.js"), R=require("./render3d.js");
const sdk=require("./crosscap-sdk.js");

function image(features,settings) {
  const mesh=Geometry.build(features);
  const size=384;
  const camera=R.projection(mesh,size,size,{...R.defaults,...settings});
  const pixels=new Uint8ClampedArray(4*size*size);
  const depth=R.raster(mesh,size,size,camera,pixels);
  const index=p=>Math.floor(p.y)*size+Math.floor(p.x);
  return {pixels,camera,depth,z:p=>depth[index(p)],alpha:p=>pixels[index(p)*4+3]};
}

test("an inner boundary is open from above and below, with a filled disk around it",()=>{
  const features=D.add([], "boundary", .34,.08,.12);
  for(const sign of [-1,1]){
    const {camera,alpha}=image(features,{elevation:sign*Math.PI/2});
    assert.equal(alpha(camera.project({...features[0],z:0})),0);
    assert.equal(alpha(camera.project({x:0,y:0,z:0})),255);
    assert.equal(alpha(camera.project({x:.38,y:.6,z:0})),255);
    assert.equal(alpha(camera.project({x:1.08,y:0,z:0})),0);
  }
});

test("depth hides a strand passing under the arch from above, and reveals it from below",()=>{
  const features=D.addHandle([],0,0,.14,.78);
  for(const sign of [-1,1]){
    const {camera,z}=image(features,{elevation:sign*Math.PI/2});
    const center=camera.project({x:0,y:0,z:0});
    if(sign===1) assert.ok(z(center)>center.z+.45*camera.scale);
    else assert.ok(Math.abs(z(center)-center.z)<1e-4);
  }
});

test("moving punctures follow their arc endpoints in 3D through a half twist",()=>{
  const f=D.add(D.add([], "puncture",-.4,0),"puncture",.4,0);
  const plan=D.compile(f,[{op:"H",pair:["p1","p2"]}],{kind:"arc",pieces:[[S.point(-.4,0),S.point(-1,0)]]});
  for(const t of [0,.15,.4,.8,1]) {
    const frame=plan.frame(t);
    assert.ok(S.distance(frame.lines[0][0],R.movingMark(f[0],frame))<1e-7);
  }
});

test("portable SDK lifts the animated torus without splitting a handle seam",()=>{
  const f=sdk.addHandle([],0,0,.14,.78), mesh=sdk.geometry3d.build(f);
  const m=[{op:"A",pair:["h1","h2"]}];
  const plan=sdk.compile(f,m,{kind:"arc",...sdk.presets(f).arc[0]});
  const player=sdk.timeline.create(plan,f,m,"arc",{onlyEnd:true});
  assert.equal(player.duration,1.4);
  for(const t of [0,1,1.04,1.16,1.32,1.4]){
    const frame=player.frame(t);
    const paths=frame.lines.map(l=>mesh.path(l));
    assert.equal(paths.length,2);
    const p=paths[0].at(-1),q=paths[1][0];
    assert.ok(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<1e-7);
    assert.ok(p.z>.35);
    assert.ok(paths.every(l=>l.every(p=>Number.isFinite(p.x+p.y+p.z))));
  }
});
