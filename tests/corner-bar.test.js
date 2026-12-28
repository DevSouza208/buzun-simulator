import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerBar,barSignBoards} from '../src/corner-bar.js';
import {frontages,facade} from '../src/orla.js';
import {ORLA_CATALOG} from '../src/orla-catalog.js';
import {getOfficialNetwork} from '../src/official-roads.js';
import {beachfrontLots,intersectsRoad,createOfficialCityIndex} from '../src/official-city-layout.js';
import {collidesWithCity} from '../src/city-layout.js';
import {intersectConvex} from '../src/road-surface.js';
import {localToWorld} from '../src/city-access.js';

test('bar térreo ocupa o terreno oeste da esquina sem substituir lojas ou shopping',()=>{
  const n=getOfficialNetwork(),lots=beachfrontLots(n),bar=lots.find(l=>l.model.id===cornerBar.id);
  assert.ok(bar&&lots.some(l=>l.model.id==='shopping-enseada'));
  assert.equal(bar.x,620);assert.equal(bar.z,-21);assert.equal(Math.abs(bar.yaw),0);
  assert.equal(bar.modelIndex,ORLA_CATALOG.findIndex(m=>m.id===cornerBar.id));
  assert.equal(frontages().find(l=>l.model.id===cornerBar.id).shop,undefined);
  assert.equal(intersectsRoad(bar.lotPolygon,n),false);
  for(const other of lots.filter(l=>l!==bar))assert.equal(intersectConvex(bar.lotPolygon,other.lotPolygon).length,0);
  const index=createOfficialCityIndex(lots,n),access=index.accessFor(bar)[0];
  assert.equal(access.destination,'street');assert.ok(access.slope<.15);
  const at=(x,z)=>{const p=localToWorld(bar,x,z);return collidesWithCity(index,p.x,p.z,0,{width:.45,length:.45});};
  assert.equal(at(0,-3),true);assert.equal(at(4,6.65),true);
  assert.equal(at(0,6.65),false);assert.equal(at(0,9.4),false);
});

test('fachada, mesas e toldo usam peças finitas confinadas ao lote',()=>{
  const parts=[];
  facade(cornerBar,(x,y,z,w,h,d,color,finish=0,pitch=0,shape='box',angle=0,yaw=0)=>parts.push({x,y,z,w,h,d,color,finish,pitch,angle,yaw}));
  assert.ok(parts.length>70&&parts.length<180);
  for(const p of parts){
    assert.ok(Object.values(p).every(Number.isFinite));
    assert.ok(p.w>0&&p.h>0&&p.d>0);
    assert.ok(Math.abs(p.x)+p.w/2<=cornerBar.width/2+.10);
    assert.ok(Math.abs(p.z)+p.d/2<=cornerBar.depth/2+.10);
    assert.ok(p.y+p.h/2<=cornerBar.height&&p.y-p.h/2>=-.01);
  }
  assert.equal(barSignBoards.length,2);
});
