import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerBar,barSignBoards} from '../src/corner-bar.js';
import {frontages,facade} from '../src/orla.js';
import {ORLA_CATALOG} from '../src/orla-catalog.js';
import {getOfficialNetwork} from '../src/official-roads.js';
import {beachfrontLots,intersectsRoad,createOfficialCityIndex} from '../src/official-city-layout.js';
import {collidesWithCity,rectangle} from '../src/city-layout.js';
import {intersectConvex,pointInConvex} from '../src/road-surface.js';
import {localToWorld} from '../src/city-access.js';

test('bar térreo ocupa o terreno oeste da esquina sem substituir lojas ou shopping',()=>{
  const n=getOfficialNetwork(),lots=beachfrontLots(n),bar=lots.find(l=>l.model.id===cornerBar.id);
  assert.ok(bar&&lots.some(l=>l.model.id==='shopping-enseada'));
  assert.equal(bar.x,619);assert.equal(bar.z,-30.5);assert.equal(Math.abs(bar.yaw),0);
  assert.equal(bar.modelIndex,ORLA_CATALOG.findIndex(m=>m.id===cornerBar.id));
  assert.equal(frontages().find(l=>l.model.id===cornerBar.id).shop,undefined);
  assert.equal(intersectsRoad(bar.lotPolygon,n),false);
  for(const other of lots.filter(l=>l!==bar))assert.equal(intersectConvex(bar.lotPolygon,other.lotPolygon).length,0);
  const index=createOfficialCityIndex(lots,n),access=index.accessFor(bar)[0];
  assert.equal(access.destination,'street');assert.ok(access.slope<.15);
  const at=(x,z)=>{const p=localToWorld(bar,x,z);return collidesWithCity(index,p.x,p.z,0,{width:.45,length:.45});};
  assert.equal(at(0,-3),true);assert.equal(at(7,14.2),true);
  assert.equal(at(-6,14.2),false);assert.equal(at(23,15.5),false);
  assert.equal(at(23,-12),false); // outside the chamfer, no invisible wall
  assert.equal(bar.polygon.length,5);
  for(const solid of bar.collisionParts)assert.ok(solid.polygon.every(p=>pointInConvex(bar.polygon,p.x,p.z)));
  assert.ok(access.run<10);
});

test('fachada, mesas e toldo usam peças finitas confinadas ao lote',()=>{
  const parts=[];
  facade(cornerBar,(x,y,z,w,h,d,color,finish=0,pitch=0,shape='box',angle=0,yaw=0)=>parts.push({x,y,z,w,h,d,color,finish,pitch,shape,angle,yaw}));
  assert.ok(parts.length>70&&parts.length<450);
  for(const p of parts){
    assert.ok(Object.entries(p).filter(([k])=>k!=='shape').every(([,v])=>Number.isFinite(v)));
    assert.ok(p.w>0&&p.h>0&&p.d>0);
    const c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw));
    assert.ok(Math.abs(p.x)+(c*p.w+s*p.d)/2<=cornerBar.width/2+.25);
    assert.ok(Math.abs(p.z)+(s*p.w+c*p.d)/2<=cornerBar.depth/2+.25);
    assert.ok(p.y+p.h/2<=cornerBar.height&&p.y-p.h/2>=-.01);
    if(p.shape==='box')assert.ok(rectangle(p.x,p.z,p.yaw,p.w,p.d).every(q=>pointInConvex(cornerBar.footprint.map(([x,z])=>({x,z})),q.x,q.z)));
  }
  assert.ok(parts.some(p=>p.shape==='bar-building'));
  assert.ok(parts.some(p=>p.shape==='bar-lot'));
  assert.equal(barSignBoards.length,2);
  assert.ok(barSignBoards.some(p=>p.yaw>Math.PI/2&&p.yaw<Math.PI));
});
