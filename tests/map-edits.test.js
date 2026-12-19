import test from 'node:test';
import assert from 'node:assert/strict';
import {createEdits,emptyEdits,readEdits,gradeAt,footprint} from '../src/map-edits.js';
import {getOfficialNetwork} from '../src/official-roads.js';
import {officialCityTerrainHeight,decodeOfficialLots} from '../src/official-city-layout.js';
import {LOT_PARTS} from '../src/official-lots-data.js';
import {collidesWithCity} from '../src/city-layout.js';
const network=getOfficialNetwork(),lots=decodeOfficialLots(LOT_PARTS.join(''),network);
const editor=createEdits(lots,network,emptyEdits()),index=editor.index;
const height=(x,z)=>officialCityTerrainHeight(x,z,index,network);
test('legacy pavement ignores stored elevation and preserves the ground',()=>{
  const o={id:'user:1',type:'walk',x:0,z:0,y:2,yaw:.63,width:2,depth:8};
  const player={x:0,z:0};
  for(let x=160;x<500;x+=5){
    o.x=x;o.z=1420;if(!editor.check(o,player))break;
  }
  assert.equal(editor.check(o,player),'');
  const before=height(o.x,o.z),samples=[o,...footprint(o)].map(p=>height(p.x,p.z));
  for(const delta of [-.75,.75]){
    o.y=before+delta;
    editor.apply(readEdits(JSON.stringify({...emptyEdits(),items:[o]})));
    assert.deepEqual([o,...footprint(o)].map(p=>height(p.x,p.z)),samples);
    assert.equal(gradeAt(o,o.x+20,o.z),0);
    assert.equal(editor.check({...o,id:'user:2'},player),'Sobreposição com outra edição');
    editor.apply(emptyEdits());assert.equal(height(o.x,o.z),before);
  }
});
test('moving a generated building updates selection and collision indices and can be undone',()=>{
  const lot=lots.find(l=>l.model.category==='residential');
  const probe=(x,z)=>collidesWithCity(index,x,z,0,{width:1,length:1});
  assert.ok(probe(lot.x,lot.z));
  const o={id:lot.id,type:'house',modelIndex:lot.modelIndex,x:0,z:1420,y:2,yaw:0};
  for(let x=100;x<1000;x+=4){o.x=x;if(!editor.check(o,{x:0,z:0}))break;}
  assert.equal(editor.check(o,{x:0,z:0}),'');
  o.y=height(o.x,o.z);
  editor.apply({version:1,removed:[lot.id],items:[o]});
  assert.ok(!probe(lot.x,lot.z));assert.ok(probe(o.x,o.z));
  editor.apply(emptyEdits());
  assert.ok(probe(lot.x,lot.z));assert.ok(!probe(o.x,o.z));
});
test('corrupt local map edits fail validation',()=>{
  assert.throws(()=>readEdits('{"version":1,"items":[{}],"removed":[]}'));
});

import {partsOf,projection} from '../src/paving.js';
import {rectangle} from '../src/city-layout.js';
import {attachWalks} from '../src/walk-network.js';
import {buildOfficialRoadChunk} from '../src/official-roads.js';

// Exercise the real worker pipeline, including clipping against asphalt.
function pavingMesh(parts,cx,cz,n,h){
  const key=cx+','+cz,roads=n.sidewalk.get(key)??[];
  n.asphalt=n.sidewalk;
  const data={paving:new Map([[key,parts]]),erasers:new Map(),accessChunks:new Map()};
  attachWalks(n,data,h);
  const heights=Float64Array.from({length:33*33},(_,i)=>h(cx*32+i%33,cz*32+Math.floor(i/33)));
  const walks=heights.slice();
  return buildOfficialRoadChunk({cx,cz,all:roads,cuts:[],segs:[],paint:[],humpPaint:[],walks,heights,
    bumps:new Float32Array(heights.length),...n.walkLayer(cx,cz,[],walks,heights)}).sidewalk;
}
test('drawn paths round corners, fit adjacent chunks and trim the street',()=>{
  const path={type:'path',id:'user:draw',x:26,z:10,y:0,yaw:0,width:2,points:[
    {x:26,z:10,y:3},{x:37,z:10,y:5},{x:37,z:18,y:4}]};
  const saved=readEdits(JSON.stringify({...emptyEdits(),items:[path]}));
  const parts=partsOf(saved.items[0]);
  assert.equal(projection(parts[1],31.5,10).distance,0);
  const road={roadId:'road',polygon:rectangle(37,18,0,8,4)};
  const n={sidewalk:new Map([['1,0',[road]]])};
  for(const cx of [0,1]){
    const data=pavingMesh(parts,cx,0,n,()=>3);
    assert.ok(data.indices.length>0);
    const xs=data.positions.filter((_,i)=>i%3===0);
    assert.ok(xs.includes(32));
    for(let i=0;i<data.positions.length;i+=3){
      assert.ok(xs[i/3]>=cx*32&&xs[i/3]<=cx*32+32);
      assert.ok(data.positions[i+2]<=16);
    }
  }
});
test('freehand stroke leaves terrain unchanged even with stored height offsets',()=>{
  const path={type:'path',id:'user:test',x:0,z:0,y:-.4,yaw:0,width:2,points:[]};
  for(let x=100;x<600;x+=4){
    path.x=x;path.z=1420;
    path.points=[0,2,4].map(d=>({x:x+d,z:1420,y:height(x+d,1420)}));
    if(!editor.check(path,{x:0,z:0}))break;
  }
  assert.equal(editor.check(path,{x:0,z:0}),'');
  const old=height(path.x+2,path.z);
  editor.apply({...emptyEdits(),items:[path]});
  assert.equal(height(path.x+2,path.z),old);
  editor.apply(emptyEdits());
  assert.equal(height(path.x+2,path.z),old);
});

test('paving follows a crest and a valley rather than interpolating endpoint heights',()=>{
  const path={id:'test',width:2,y:3,points:[{x:2,z:5,y:50},{x:10,z:5,y:50}]};
  const h=(x,z)=>Math.abs(x-6);
  const {positions}=pavingMesh(partsOf(path),0,0,{sidewalk:new Map()},h);
  let valley=false;
  for(let i=0;i<positions.length;i+=3){
    const [x,y,z]=positions.slice(i,i+3);
    assert.ok(Math.abs(y-h(x,z)-.15)<1e-6||Math.abs(y-h(x,z))<1e-6);
    if(x===6&&z===5)valley=true;
  }
  assert.ok(valley);
});

test('saved manual benches keep their editor slot',async()=>{
  const {props}=await import('../src/map-edits.js');
  const bench={id:'user:bench',type:'prop',modelIndex:4,x:210,z:1420,y:0,yaw:0};
  const state=readEdits(JSON.stringify({...emptyEdits(),items:[bench]}));
  assert.equal(props[state.items[0].modelIndex].id,'landscape/bench');
});
