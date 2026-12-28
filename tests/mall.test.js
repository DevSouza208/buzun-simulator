import test from 'node:test';
import assert from 'node:assert/strict';
import {mall,mallSignBoards} from '../src/mall.js';
import {frontages,facade} from '../src/orla.js';
import {ORLA_CATALOG} from '../src/orla-catalog.js';
import {getOfficialNetwork,officialRoadChunk} from '../src/official-roads.js';
import {beachfrontLots,intersectsRoad,officialCityTerrainHeight,officialCityElevation} from '../src/official-city-layout.js';
import {collidesWithCity} from '../src/city-layout.js';
import {intersectConvex} from '../src/road-surface.js';
import {createEdits,emptyEdits} from '../src/map-edits.js';
import {attachWalks} from '../src/walk-network.js';
import {chunkAt,chunkKey} from '../src/chunks.js';

test('Shopping Enseada fica no canto livre a leste da Luz com fachada para o mar, sem remover vizinhos',()=>{
  const network=getOfficialNetwork(),lots=beachfrontLots(network),lot=lots.find(l=>l.model.id===mall.id);
  assert.ok(lot);assert.equal(lot.roadId,'road-5');
  assert.equal(lot.x,707);assert.equal(lot.z,-53);assert.equal(Math.abs(lot.yaw),0);
  assert.equal(lot.modelIndex,ORLA_CATALOG.findIndex(m=>m.id===mall.id));
  assert.equal(frontages().find(l=>l.model.id===mall.id).shop,undefined);
  assert.equal(intersectsRoad(lot.lotPolygon,network),false);
  for(const other of lots.filter(l=>l!==lot))assert.equal(intersectConvex(lot.lotPolygon,other.lotPolygon).length,0);
  const index=createEdits(lots,network,emptyEdits()).index;
  attachWalks(network,index,(x,z)=>officialCityTerrainHeight(x,z,index,network),(x,z)=>officialCityElevation(x,z,index,network));
  assert.equal(collidesWithCity(index,lot.x,lot.z,0),true);
  assert.equal(collidesWithCity(index,707,-7,0),false);
  const access=index.accessFor(lot)[0];assert.equal(access.destination,'street');assert.ok(access.run>18&&access.slope<.15);
  const chunk=chunkAt(707,-16);assert.ok(index.accessChunks.get(chunkKey(chunk.x,chunk.z)).includes(lot));
  const data=officialRoadChunk(chunk.x,chunk.z,network);assert.ok(data.sidewalk.indices.length);
});

test('fachada do shopping usa peças finitas dentro do lote e placas voltadas à Orla e à Luz',()=>{
  const parts=[];
  facade(mall,(x,y,z,w,h,d,color,finish=0)=>parts.push({x,y,z,w,h,d,color,finish}));
  assert.ok(parts.length>50&&parts.length<150);
  for(const p of parts){
    assert.ok(Object.values(p).every(Number.isFinite));
    assert.ok(p.w>0&&p.h>0&&p.d>0);
    assert.ok(Math.abs(p.x)+p.w/2<=mall.width/2+.15);
    assert.ok(Math.abs(p.z)+p.d/2<=mall.depth/2+.15);
    assert.ok(p.y+p.h/2<=mall.height&&p.y-p.h/2>=-.01);
  }
  assert.equal(mallSignBoards.length,2);
  assert.ok(mallSignBoards.some(s=>s.yaw===0)&&mallSignBoards.some(s=>s.yaw===-Math.PI/2));
});
