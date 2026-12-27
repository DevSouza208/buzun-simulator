import assert from 'node:assert/strict';
import {officialRoadSurfaceHeight,officialRoadBase,HUMP_HEIGHT,getOfficialNetwork,canDriveRoadMap,getRoadMapSpawn,officialRoadChunk,isRoadMapPassable} from '../src/official-roads.js';
import {decodeOfficialLots,intersectsRoad,officialCityElevation,officialCityTerrainHeight} from '../src/official-city-layout.js';
import {createEdits,emptyEdits} from '../src/map-edits.js';
import {LOTS} from '../src/coastal-lots.js';
import {siteParts} from '../src/coastal-sites.js';
import {OFFICIAL_SPAWNS,isOfficialLand} from '../src/official-map.js';
import {rectangle,collidesWithCity} from '../src/city-layout.js';
import {chunkAt,chunkKey} from '../src/chunks.js';
import {attachWalks,walkContacts} from '../src/walk-network.js';

const net=getOfficialNetwork(),lots=decodeOfficialLots(LOTS,net);
const {index,apply}=createEdits(lots,net,emptyEdits());
attachWalks(net,index,(x,z)=>officialCityTerrainHeight(x,z,index,net),(x,z)=>officialCityElevation(x,z,index,net));
const visited=new Set([0]);
for(const id of visited)for(const r of net.roads)if(r.a===id||r.b===id){visited.add(r.a);visited.add(r.b);}
assert.equal(visited.size,net.nodes.length);
assert.equal(new Set(lots.map(l=>l.modelIndex)).size,12);
assert.ok(lots.length>5000);
for(const o of siteParts())if(o.solid)assert.ok(!intersectsRoad(rectangle(o.x,o.z,0,o.w,o.d),net));
for(const l of lots){
  assert.ok(l.polygon.every(q=>isOfficialLand(q.x,q.z)));
  assert.ok(!intersectsRoad(l.polygon,net));
}
for(const road of net.roads)assert.ok(road.samples.every(p=>isRoadMapPassable(p.x,p.z,net)));
assert.ok(!isRoadMapPassable(-440,130,net));
assert.ok(!isRoadMapPassable(182,310,net));
assert.ok(isRoadMapPassable(-440,10,net));
assert.ok(isRoadMapPassable(0,310,net));
for(const s of OFFICIAL_SPAWNS){
  const p=getRoadMapSpawn(s.id,net),c=chunkAt(p.x,p.z);
  assert.ok(Math.hypot(s.x-p.x,s.z-p.z)<40);
  assert.ok(canDriveRoadMap(p,undefined,net));
  assert.ok(!collidesWithCity(index,p.x,p.z,p.yaw));
  const data=officialRoadChunk(c.x,c.z,net);
  for(const mesh of [data.asphalt,data.sidewalk,data.white,data.yellow])assert.ok(mesh.positions.every(Number.isFinite));
  assert.ok(data.asphalt.positions.length);
}
// Inner streets must be reachable, populated and follow the urban hills.
const alleys=net.roads.filter(r=>r.kind==='neighborhood');
assert.ok(alleys.length>=180);
assert.ok(lots.filter(l=>net.roads[l.roadIndex].kind==='neighborhood').length>2000);
assert.ok(alleys.some(r=>r.samples.some(p=>p.y>12)));
assert.ok(alleys.some(r=>net.nodes[r.b].roads.length===1));
for(const r of alleys)assert.ok(net.nodes[r.a].roads.length>=3);
// Measure both tire paths, including diagonals and off-grid crests.
assert.ok(net.humps.length);
for(const h of net.humps){
  let peak=0;
  for(let i=-10;i<=10;i++){
    let axle=0;
    for(const w of [-.75,.75]){
      const x=h.x+i*.1*h.tx-w*h.tz,z=h.z+i*.1*h.tz+w*h.tx;
      axle+=(officialRoadSurfaceHeight(x,z,net)-officialRoadBase(x,z,net))/2;
    }
    peak=Math.max(peak,axle);
  }
  assert.ok(peak>=.14&&peak<=HUMP_HEIGHT+1e-6);
}

import {BLOCK_WALKS} from '../src/block-walks.js';
import {intersectConvex,pointInConvex} from '../src/road-surface.js';
assert.ok(BLOCK_WALKS.length>500);
for(const [key,parts] of index.paving){
  for(const part of parts){
    for(const obstacle of [net.asphalt,index.collisionChunks]){
      assert.ok(!obstacle.get(key)?.some(o=>intersectConvex(o.polygon,part.polygon).length));
    }
  }
}
for(const [x,z] of BLOCK_WALKS){
  const c=chunkAt(x,z),key=chunkKey(c.x,c.z);
  assert.ok(net.sidewalk.get(key)?.some(s=>pointInConvex(s.polygon,x,z)));
}
for(let i=0;i<BLOCK_WALKS.length;i+=210){
  const line=BLOCK_WALKS[i],x=line.at(-2),z=line.at(-1),c=chunkAt(x,z);
  const mesh=officialRoadChunk(c.x,c.z,net).sidewalk;
  assert.ok(Number.isFinite(walkContacts(mesh)(x+.03,z+.03)));
  assert.ok(index.coveredByEdit({x,z}));
}
const [x,z]=BLOCK_WALKS[0].slice(-2);
assert.ok(Number.isFinite(index.alleyAt(x,z)));
apply({version:1,removed:[],items:[{type:'path',mode:'erase',id:'cut',width:4,points:[{x:x-2,z},{x:x+2,z}]}]});
assert.equal(index.alleyAt(x,z),-Infinity);
apply(emptyEdits());
assert.ok(Number.isFinite(index.alleyAt(x,z)));
