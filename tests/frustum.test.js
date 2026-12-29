import test from 'node:test';
import assert from 'node:assert/strict';
import {frustumPlanes,intersectsFrustum,withCulledRoots} from '../src/frustum.js';
const box=(x,y,z,w=1,h=w,d=w)=>({min:[x-w/2,y-h/2,z-d/2],max:[x+w/2,y+h/2,z+d/2]});
const perspective=(near=1,far=100,aspect=1)=>[
  1/aspect,0,0,0, 0,1,0,0, 0,0,-(far+near)/(far-near),-1, 0,0,-2*near*far/(far-near),0
];
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
test('six perspective planes reject rear, side, top, near and far chunks',()=>{
  const p=frustumPlanes(perspective());
  assert.equal(p.length,6);
  assert.ok(intersectsFrustum(box(0,0,-40),p));
  for(const b of [box(0,0,10),box(60,0,-40),box(0,60,-40),box(0,-60,-40),box(0,0,-.2,.1),box(0,0,-120)])
    assert.equal(intersectsFrustum(b,p),false);
  assert.ok(intersectsFrustum(box(42,0,-40,8),p));
  assert.ok(intersectsFrustum(box(0,80,-40,32,120,32),p));
  assert.ok(intersectsFrustum(box(0,0,-100,5),p));
});
test('frustum follows rotated camera, projection aspect and orthographic views',()=>{
  const v=perspective();for(const col of [0,2])for(let i=0;i<4;i++)v[4*col+i]*=-1;
  const reverse=frustumPlanes(v);
  assert.ok(intersectsFrustum(box(0,0,40),reverse));
  assert.equal(intersectsFrustum(box(0,0,-40),reverse),false);
  assert.ok(intersectsFrustum(box(60,0,-40),frustumPlanes(perspective(1,100,2))));
  assert.equal(intersectsFrustum(box(2,0,0),frustumPlanes(identity)),false);
  assert.ok(intersectsFrustum(box(.9,0,0),frustumPlanes(identity)));
  assert.ok(intersectsFrustum(null,reverse));
  assert.ok(intersectsFrustum(box(0,0,20),null));
});
test('render passes independently cull roots, preserve shadow casters and restore visibility',()=>{
  const roots=[
    {root:{visible:true},bounds:box(0,0,-30),castsShadow:true},
    {root:{visible:true},bounds:box(0,0,0),castsShadow:true},
    {root:{visible:true},bounds:box(0,0,0),castsShadow:false},
    {root:{visible:false},bounds:box(0,0,-30),castsShadow:false},
    {root:{visible:true},bounds:box(100,0,0),castsShadow:true},
  ];
  const p=frustumPlanes(perspective()),shadow=frustumPlanes(identity);
  const state=()=>roots.map(r=>r.root.visible);
  const stats=withCulledRoots(roots,p,shadow,()=>assert.deepEqual(state(),[true,true,false,false,false]));
  assert.deepEqual(stats,{tested:4,visible:2,culled:2,shadowProtected:1});
  assert.deepEqual(state(),[true,true,true,false,true]);
  withCulledRoots(roots,shadow,null,()=>assert.deepEqual(state(),[false,true,true,false,false]));
  assert.deepEqual(state(),[true,true,true,false,true]);
  assert.throws(()=>withCulledRoots(roots,p,null,()=>{throw Error('render failed');}));
  assert.deepEqual(state(),[true,true,true,false,true]);
});
