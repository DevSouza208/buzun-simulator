import test from 'node:test';
import assert from 'node:assert/strict';
import {fillFaces,snapEdge} from '../src/walk-tools.js';
import {attachWalks,walkContacts} from '../src/walk-network.js';
import {polygonArea} from '../src/road-surface.js';
import {partsOf} from '../src/paving.js';
import {rectangle} from '../src/city-layout.js';
import {buildOfficialRoadChunk} from '../src/official-roads.js';
import {readEdits,emptyEdits} from '../src/map-edits.js';

const path=(points,mode)=>({id:'user:test',type:'path',x:12,z:12,y:0,yaw:0,width:2,mode,points:points.map(([x,z])=>({x,z,y:0}))});
const area=path([[10,10],[16,10],[16,13],[13,13],[13,16],[10,16]],'fill');
test('concave area, reversed winding and invalid crossing',()=>{
  for(const ring of [area.points,[...area.points].reverse()])
    assert.equal(fillFaces(ring).reduce((a,t)=>a+polygonArea(t),0),27);
  const saved={...emptyEdits(),items:[area]};
  assert.deepEqual(readEdits(JSON.stringify(saved)),saved);
  assert.throws(()=>readEdits(JSON.stringify({...saved,items:[path([[0,0],[3,3],[0,3],[3,0]],'fill')]})));
});
const street={roadId:'sidewalk',polygon:rectangle(8,16,0,8,28)};
const road={roadId:'road',polygon:rectangle(8,16,0,4,28)};
function surface(items,cx=0,streets=[street],roads=[road]){
  const key=cx+',0',layer=mode=>new Map([[key,items.filter(o=>(o.mode==='erase')===mode).flatMap(partsOf)]]);
  const network={sidewalk:new Map([[key,streets]]),asphalt:new Map([[key,roads]])};
  const index={accessChunks:new Map(),erasers:layer(true),paving:layer(false)};
  attachWalks(network,index,()=>0);
  const grid=()=>new Float64Array(33*33),walks=grid(),heights=grid();
  const data={cx,cz:0,all:roads,segs:[],cuts:[],paint:[],humpPaint:[],walks,heights,bumps:grid(),...network.walkLayer(cx,0,streets,walks,heights)};
  const {sidewalk}=buildOfficialRoadChunk(structuredClone(data));
  assert.ok(sidewalk.positions.every(Number.isFinite));
  return walkContacts(sidewalk);
}
test('street and added area share an edge, leaving asphalt and concavity clear',()=>{
  const y=surface([area]);
  assert.equal(y(9,11),-Infinity);
  assert.equal(y(15,15),-Infinity);
  assert.ok(Math.abs(y(11.9999,11)-y(12.0001,11))<.001);
  assert.ok(Math.abs(y(15,11)-.15)<1e-6);
});
test('automatic eraser, manual replacement and undo',()=>{
  const cut=path([[11,9],[11,16]],'erase');
  assert.equal(surface([cut])(11,11),-Infinity);
  assert.ok(surface([cut,area])(11,11)>0);
  assert.ok(surface([])(11,11)>0);
});
test('diagonal crossing a chunk boundary has the same wheel height',()=>{
  const items=[path([[27,9],[37,19]])];
  const a=surface(items,0,[],[]),b=surface(items,1,[],[]);
  assert.ok(Math.abs(a(31.9999,14)-b(32.0001,14))<1e-6);
});
test('snap is local and preserves far points',()=>{
  const n={sidewalk:new Map([['0,0',[street]]]),asphalt:new Map()};
  for(const [x,target] of [[12.42,12],[13,13]])
    assert.equal(snapEdge({x,z:13,y:0},n,{paving:new Map()}).x,target);
});

import {closeCornerGaps} from '../src/walk-network.js';
test('corner infill joins only the facing interval, preserving lawns and buildings',()=>{
  const strip={a:{x:0,z:0},dx:6,dz:0,length:6,width:2};
  const walk=z=>({polygon:rectangle(3,z,0,4,2)});
  for(const side of [1,-1]){
    const near=walk(side*2.5);
    const patches=closeCornerGaps(strip,[near]);
    assert.equal(patches.length,1);
    assert.ok(Math.abs(polygonArea(patches[0].polygon)-2)<1e-6);
    assert.equal(closeCornerGaps(strip,[walk(side*3.5)]).length,0);
    assert.equal(closeCornerGaps(strip,[near],[walk(side*1.25)]).length,0);
  }
});

import {getOfficialNetwork} from '../src/official-roads.js';
import {beachfrontLots,createOfficialCityIndex} from '../src/official-city-layout.js';
import {commercialFrontage,entranceStrip} from '../src/walk-network.js';
import {localToWorld} from '../src/city-access.js';
import {pointInConvex} from '../src/road-surface.js';
test('commercial frontage reaches the full facade while homes retain their yards',()=>{
  const network=getOfficialNetwork(),lots=beachfrontLots(network),index=createOfficialCityIndex(lots,network);
  let commercial=0,connected=0,houses=0;
  for(const lot of lots){
    const eligible=lot.model.modular&&lot.model.category==='commercial'&&!lot.model.footprint;
    if(eligible)commercial++;
    if(lot.model.residentialKind)houses++;
    for(const link of index.accessFor(lot)){
      const strip=entranceStrip(link);
      if(!strip)continue;
      const apron=commercialFrontage(lot,link,strip,network,index);
      if(!eligible){assert.equal(apron,null);continue;}
      if(!apron)continue;
      connected++;
      for(const x of [-lot.width*.45,lot.width*.45]){
        const p=localToWorld(lot,x,lot.depth/2+.03);
        assert.ok(pointInConvex(apron.polygon,p.x,p.z));
      }
      assert.ok(apron.length>0&&apron.run>0);
    }
  }
  assert.ok(commercial>100&&houses>50);
  assert.ok(connected>=commercial*.97);
});
