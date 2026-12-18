import test from 'node:test';
import assert from 'node:assert/strict';
import {LOT_PARTS} from '../src/official-lots-data.js';
import {decodeOfficialLots,createOfficialCityIndex,officialCityTerrainHeight,intersectsRoad,chunksForBounds} from '../src/official-city-layout.js';
import {getOfficialNetwork,officialRoadBase,officialRoadSurfaceHeight,officialRoadChunk,HUMP_HEIGHT,HUMP_SPACING,pointAtRoad,getRoadMapSpawn} from '../src/official-roads.js';
import {isBuildingZone,urbanZoneAt,officialDistrictAt,ZONES} from '../src/official-urban.js';
import {isOfficialLand,OFFICIAL_SPAWNS} from '../src/official-map.js';
import {intersectConvex} from '../src/road-surface.js';
import {collidesWithCity} from '../src/city-layout.js';
import {VEHICLE_CATALOG} from '../src/vehicle-catalog.js';
import {chunkAt} from '../src/chunks.js';
const n=getOfficialNetwork(),lots=decodeOfficialLots(LOT_PARTS.join(''),n),index=createOfficialCityIndex(lots,n);

test('official lots are zoned, dry, non-overlapping and clear of pavement',()=>{
  assert.ok(lots.length>15000);
  const categories=new Set();
  for(const l of lots){
    categories.add(l.model.category);
    for(const p of [{x:l.x,z:l.z},...l.lotPolygon]){
      const zone=urbanZoneAt(p.x,p.z);
      assert.ok(isOfficialLand(p.x,p.z)&&isBuildingZone(zone),l.id);
      assert.equal(zone===ZONES.industrial,l.model.category==='industrial',l.id);
    }
    assert.ok(!intersectsRoad(l.lotPolygon,n),l.id);
    const seen=new Set();
    for(const key of chunksForBounds(l.bounds))for(const other of index.collisionChunks.get(key)??[]){
      if(other===l||seen.has(other))continue;seen.add(other);
      assert.equal(intersectConvex(l.polygon,other.polygon).length,0,l.id);
    }
  }
  assert.deepEqual([...categories].sort(),['commercial','industrial','residential']);
});
test('building pads agree with terrain mesh and front access geometry is generated nearby',()=>{
  let front=0,total=0;
  for(let i=0;i<lots.length;i+=101){
    const l=lots[i];total++;
    assert.ok(Math.abs(officialCityTerrainHeight(l.x,l.z,index,n)-l.pad)<.15,l.id);
    const a=index.accessFor(l);
    if(a.some(r=>!r.door.rear))front++;
    for(const r of a){assert.ok(r.slope<=.5);assert.ok(r.triangles.length>0);}
  }
  assert.ok(front/total>.85,front+'/'+total+' front accesses');
  for(const s of OFFICIAL_SPAWNS)for(const v of VEHICLE_CATALOG){
    const p=getRoadMapSpawn(s.id,n);assert.ok(!collidesWithCity(index,p.x,p.z,p.yaw,v),s.id+':'+v.id);
  }
});
test('humps are spaced on residential local roads and geometry follows the physical surface',()=>{
  const last=new Map();assert.ok(n.humps.length>220);
  for(const h of n.humps){
    const r=n.roads.find(r=>r.id===h.roadId);
    assert.ok(['local','neighborhood'].includes(r.kind));assert.ok(h.s-(last.get(r.id)??-Infinity)>=HUMP_SPACING);last.set(r.id,h.s);
    assert.ok([-1,1].some(side=>{const reach=r.width/2+r.sidewalk+6;return officialDistrictAt(h.x-h.tz*side*reach,h.z+h.tx*side*reach,'local')==='residential';}));
    const delta=officialRoadSurfaceHeight(h.x,h.z,n)-officialRoadBase(h.x,h.z,n);
    assert.ok(delta>.025&&delta<=HUMP_HEIGHT+1e-8);
  }
  const h=n.humps[0],c=chunkAt(h.x,h.z),data=officialRoadChunk(c.x,c.z,n);
  assert.ok(data.yellow.positions.length>0);
  for(let i=0;i<data.asphalt.positions.length;i+=3){
    const [x,y,z]=data.asphalt.positions.slice(i,i+3);
    assert.ok(Math.abs(y-officialRoadSurfaceHeight(x,z,n)-.055)<.002);
  }
});
