import test from 'node:test';
import assert from 'node:assert/strict';
import {prismEntry,cameraArmLimit,resolveCameraArm} from '../src/camera-collision.js';
import {rectangle,indexCity} from '../src/city-layout.js';
import {miranteLandmarks,miranteFacade} from '../src/mirante-landmarks.js';
const floor=()=>0;
const point=(x,z,y=2.5)=>({x,y,z});
function lot(x,z,yaw,width,depth,model={height:6},base=0){
  const polygon=rectangle(x,z,yaw,width,depth);
  return {x,z,yaw,width,depth,base,accesses:[],bottom:base-.4,model,polygon,bounds:{
    minX:Math.min(...polygon.map(p=>p.x)),maxX:Math.max(...polygon.map(p=>p.x)),
    minZ:Math.min(...polygon.map(p=>p.z)),maxZ:Math.max(...polygon.map(p=>p.z))}};
}
test('swept camera catches rotated facades and near-plane grazing; clears low walls',()=>{
  const poly=rectangle(0,0,Math.PI/4,4,4);
  assert.ok(prismEntry(point(-8,0),point(8,0),poly,0,6,.28)<.5);
  assert.equal(prismEntry(point(-8,0),point(8,0),poly,0,1.8,.28),Infinity);
  const edge=rectangle(0,0,0,4,4);
  assert.equal(prismEntry(point(-5,2.2),point(5,2.2),edge,0,6,0),Infinity);
  assert.ok(prismEntry(point(-5,2.2),point(5,2.2),edge,0,6,.28)<1);
});
test('cross-chunk camera stops before wall even when desired endpoint is beyond it',()=>{
  const index=indexCity([lot(32,0,0,2,12)]);
  assert.ok(cameraArmLimit(point(27,0),point(37,0),index,floor)<.4);
  assert.ok(cameraArmLimit(point(37,0),point(27,0),index,floor)<.4);
  assert.equal(cameraArmLimit(point(27,10),point(37,10),index,floor),1);
});
test('hill yard is open above the gate but the house body blocks the arm',()=>{
  const home=lot(0,0,0,6,8,{hill:true,suburban:true,style:1,height:6},2);
  const index=indexCity([home]);
  const a=point(0,7,4.5);
  assert.equal(cameraArmLimit(a,point(0,3.1,4.5),index,floor),1);
  assert.ok(cameraArmLimit(a,point(0,0,4.5),index,floor)<1);
  assert.ok(cameraArmLimit(point(0,7,3),point(0,3.1,3),index,floor)<1);
});
test('camera immediately retracts and recovers smoothly; resets on teleport',()=>{
  const index=indexCity([lot(0,0,0,2,8)]),rig={};
  const start=point(-5,0),end=point(5,0),empty=indexCity([]);
  assert.equal(resolveCameraArm(rig,start,end,empty,floor,.016).fraction,1);
  const hit=resolveCameraArm(rig,start,end,index,floor,.016);
  assert.ok(hit.x<-1.28);
  const recover=resolveCameraArm(rig,start,end,empty,floor,.016);
  assert.ok(recover.fraction>hit.fraction&&recover.fraction<1);
  assert.equal(resolveCameraArm(rig,start,end,empty,floor,.016,true).fraction,1);
});
test('terrain between camera and vehicle limits the arm even if endpoint is clear',()=>{
  const hill=x=>x>2&&x<4?5:0;
  assert.ok(cameraArmLimit(point(0,0),point(8,0),indexCity([]),hill)<.3);
});
test('chapel tower, spire, cross and forward belfry all face the street',()=>{
  const model=miranteLandmarks.find(m=>m.landmark==='chapel'),parts=[];
  miranteFacade(model,(...args)=>parts.push(args));
  const tower=parts.filter(p=>p[1]>5.4);
  assert.ok(tower.length>=6&&tower.every(p=>p[2]>model.depth*.3));
  assert.ok(tower.some(p=>p[1]>8&&p[3]>.6));
  assert.ok(tower.some(p=>p[1]>5.4&&p[2]>model.depth*.45));
});
