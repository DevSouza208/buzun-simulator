import assert from 'node:assert/strict';
import {getOfficialNetwork,canDriveRoadMap,getRoadMapSpawn,officialRoadChunk,officialDrivingHeight,isRoadMapPassable} from '../src/official-roads.js';
import {beachfrontLots,intersectsRoad,officialCityElevation,officialCityTerrainHeight} from '../src/official-city-layout.js';
import {createEdits,emptyEdits,storageKey} from '../src/map-edits.js';
import {END,facade} from '../src/orla.js';
import {OFFICIAL_SPAWNS,isOfficialLand,isOfficialSand} from '../src/official-map.js';
import {collidesWithCity} from '../src/city-layout.js';
import {chunkAt} from '../src/chunks.js';
import {attachWalks,walkContacts} from '../src/walk-network.js';

const net=getOfficialNetwork(),lots=beachfrontLots(net);
const {index}=createEdits(lots,net,emptyEdits());
attachWalks(net,index,(x,z)=>officialCityTerrainHeight(x,z,index,net),(x,z)=>officialCityElevation(x,z,index,net));
assert.equal(net.roads.length,1);
assert.equal(net.roads[0].length,2*END);
assert.equal(net.roads[0].lanes,2);
assert.equal(index.paving.size,0);
assert.ok(!storageKey.includes('enseada'));
assert.ok(lots.length>70);
assert.ok(new Set(lots.map(l=>l.modelIndex)).size>=20);
let edge=-END;
for(const lot of lots){
  assert.ok(lot.model.modular&&lot.z<0&&lot.yaw===0);
  assert.ok(lot.x-lot.width/2>edge);
  edge=lot.x+lot.width/2;
  assert.ok(lot.polygon.every(q=>isOfficialLand(q.x,q.z)));
  assert.ok(!intersectsRoad(lot.polygon,net));
  assert.equal(index.accessFor(lot)[0]?.destination,'street');
  assert.ok(collidesWithCity(index,lot.x,lot.z,0));
  facade(lot.model,(...v)=>assert.ok(v.every(Number.isFinite)));
}
for(let x=-END;x<=END;x+=5){
  for(const z of [-5,-1.7,1.7,5])assert.ok(canDriveRoadMap({x,z,yaw:Math.PI/2},undefined,net));
  assert.ok(isOfficialSand(x,25));
  assert.ok(!isRoadMapPassable(x,65,net));
  assert.ok(officialDrivingHeight(x,12,net)>officialDrivingHeight(x,0,net)+.12);
}
for(const s of OFFICIAL_SPAWNS){
  const p=getRoadMapSpawn(s.id,net),c=chunkAt(p.x,p.z);
  assert.ok(Math.hypot(s.x-p.x,s.z-p.z)<10);
  assert.ok(canDriveRoadMap(p,undefined,net));
  assert.ok(!collidesWithCity(index,p.x,p.z,p.yaw));
  const data=officialRoadChunk(c.x,c.z,net);
  for(const mesh of [data.asphalt,data.sidewalk,data.white,data.yellow])assert.ok(mesh.positions.every(Number.isFinite));
  const top=walkContacts(data.sidewalk);
  assert.ok(Math.abs(top(p.x+.2,12)-officialDrivingHeight(p.x+.2,12,net))<.01);
}
