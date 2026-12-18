import test from 'node:test';
import assert from 'node:assert/strict';
import {sidewalkBase,getOfficialNetwork,createOfficialBasePaths,ROAD_TYPES,BRIDGE_LEVEL,pointAtRoad,isOfficialPaved,isRoadMapPassable,officialRoadBase,officialRoadSurfaceHeight,officialDrivingHeight,roadTerrainHeight,officialRoadChunk,getRoadMapSpawn,canDriveRoadMap,stopAtRoadMapBoundary} from '../src/official-roads.js';
import {OFFICIAL_SPAWNS,officialTerrainHeight,coastDistance,isOfficialSand} from '../src/official-map.js';
import {urbanZoneAt,isBuildingZone} from '../src/official-urban.js';
import {VEHICLE_CATALOG} from '../src/vehicle-catalog.js';
import {CHUNK_SIZE,chunkAt,chunkKey} from '../src/chunks.js';

const n=getOfficialNetwork();
test('digitized official network is connected, metric, with correctly joined centerlines',()=>{
  assert.equal(n.parents.filter(r=>!r.infill).length,265);assert.ok(n.nodes.length>1000);assert.ok(n.roads.length>2000);
  const seen=new Set(),pending=[0];
  while(pending.length){const id=pending.pop();if(seen.has(id))continue;seen.add(id);for(const r of n.nodes[id].roads)pending.push(r.a===id?r.b:r.a);}
  assert.equal(seen.size,n.nodes.length);
  const length=n.roads.reduce((total,r)=>total+r.length,0);
  assert.ok(length>230000&&length<245000);
  assert.equal(ROAD_TYPES.neighborhood.width,6);
  assert.equal(ROAD_TYPES.avenue.width,20.4);assert.equal(ROAD_TYPES.local.width,7.2);
  for(const r of n.roads){assert.equal(r.width,ROAD_TYPES[r.kind].width);for(const [node,p] of [[n.nodes[r.a],pointAtRoad(r,0)],[n.nodes[r.b],pointAtRoad(r,r.length)]]){assert.ok(Math.hypot(node.x-p.x,node.z-p.z)<1e-8);}}
});
test('all centerline samples have pavement and bridge corridors stay dry above water',()=>{
  let wet=0;
  for(const r of n.roads)for(const p of r.samples){
    assert.ok(isOfficialPaved(p.x,p.z,n),r.id);
    if(officialTerrainHeight(p.x,p.z)<0){wet++;assert.ok(isRoadMapPassable(p.x,p.z,n));assert.ok(officialDrivingHeight(p.x,p.z,n)>=BRIDGE_LEVEL);}
  }
  assert.ok(wet>70);assert.ok(n.bridgeIndex.size>0);
  assert.equal(isRoadMapPassable(-3900,0,n),false);
  const prev={x:300,z:1820,yaw:0,distance:10};
  const state={x:-3900,z:0,yaw:0,distance:12,speed:4};
  assert.equal(stopAtRoadMapBoundary(state,prev,n),true);assert.equal(state.distance,10);
});
test('road profiles share elevations at junctions and restrain steep raster height jumps',()=>{
  for(const node of n.nodes){const ys=node.roads.map(r=>r.samples[r.a===node.id?0:r.samples.length-1].y);assert.ok(Math.max(...ys)-Math.min(...ys)<1e-8);}
  for(const r of n.roads)for(let i=1;i<r.samples.length;i++){
    const a=r.samples[i-1],b=r.samples[i];
    assert.ok(Math.abs(b.y-a.y)/(b.s-a.s)<=.1300001);
    assert.ok(Math.abs(officialRoadBase(b.x,b.z,n)-officialRoadBase(a.x,a.z,n))/(b.s-a.s)<=.21);
  }
});
test('all vehicle/spawn combinations fit and remain on land or road',()=>{
  for(const s of OFFICIAL_SPAWNS){const p=getRoadMapSpawn(s.id,n);assert.ok(isOfficialPaved(p.x,p.z,n),s.id);for(const v of VEHICLE_CATALOG)assert.ok(canDriveRoadMap(p,v,n),s.id+':'+v.id);}
});
test('visible road meshes are bounded to their chunk and preserve surface elevations',()=>{
  const p=getRoadMapSpawn('south',n),c=chunkAt(p.x,p.z);
  const data=officialRoadChunk(c.x,c.z,n);
  assert.ok(data.asphalt.indices.length>0);assert.ok(data.sidewalk.indices.length>0);
  for(const k of ['asphalt','sidewalk','white','yellow']){
    const g=data[k];assert.equal(g.indices.length%3,0);assert.ok(g.indices.every(i=>i>=0&&i<g.positions.length/3));
    for(let i=0;i<g.positions.length;i+=3){const [x,y,z]=g.positions.slice(i,i+3);
      assert.ok(x>=c.x*CHUNK_SIZE-1e-6&&x<=(c.x+1)*CHUNK_SIZE+1e-6);
      assert.ok(z>=c.z*CHUNK_SIZE-1e-6&&z<=(c.z+1)*CHUNK_SIZE+1e-6);
      assert.ok(y>=roadTerrainHeight(x,z,n)-1e-6);
      if(k==='sidewalk'){
        const lift=y-sidewalkBase(x,z,n)-.055;
        assert.ok(Math.abs(y-officialRoadBase(x,z,n))<1e-6||lift>=.0059&&lift<=.1501);
      }else assert.ok(Math.abs(y-officialRoadSurfaceHeight(x,z,n))<.1);
    }
  }
});
test('junction signal groups and lamp placement are indexed only once',()=>{
  const signals=[...n.signalIndex.values()].flat(),lamps=[...n.lampIndex.values()].flat();
  assert.ok(signals.length>390);assert.ok(lamps.length>1600);
  const plans=new Map(n.plans.map(p=>[p.id,p]));
  for(const s of signals)assert.ok(plans.get(s.nodeId).groups.includes(s.groupId));
  assert.equal(new Set(signals.map(s=>s.x+':'+s.z)).size,signals.length);
  assert.equal(new Set(lamps.map(s=>s.x+':'+s.z)).size,lamps.length);
});

test('canal banks and south beach are physically adjacent to sidewalks',()=>{
  const groups=[{ids:[35,72,93,106,147,212],direction:[1,0],max:12},
    {ids:[42,97,116,135,149,188,215],direction:[-1,0],max:14},
    {ids:[230,248,258,259,261,262,263],direction:[0,1],max:38,beach:true}];
  for(const {ids,direction,max,beach} of groups){
    const gaps=[];let sand=0,total=0;
    for(const id of ids){
      const r=n.parents[id];
      assert.ok(r.samples.every(p=>p.y<=(beach?5.2:4.2)+1e-8),'waterfront grade '+id);
      for(let s=25;s<r.length-25;s+=25){
        const p=pointAtRoad(r,s),side=Math.sign(-p.tz*direction[0]+p.tx*direction[1]);if(!side)continue;
        const outer=r.width/2+r.sidewalk;
        const pos=d=>({x:p.x-p.tz*side*d,z:p.z+p.tx*side*d});
        let d;for(d=outer;d<outer+120;d++){const q=pos(d);if(roadTerrainHeight(q.x,q.z,n)<0)break;}
        gaps.push(d-outer);
        const q=pos(outer+6);if(beach&&isOfficialSand(q.x,q.z))sand++;total++;
        const curb=pos(outer-1);
        assert.ok(officialRoadBase(curb.x,curb.z,n)-roadTerrainHeight(curb.x,curb.z,n)<.8,'floating sidewalk '+id);
      }
    }
    gaps.sort((a,b)=>a-b);
    assert.ok(gaps[Math.floor(gaps.length*.9)]<=max,JSON.stringify(gaps));
    if(beach){assert.ok(sand/total>.85);assert.ok(gaps[Math.floor(gaps.length*.5)]>=25);}
  }
  // Canal still has a continuous wet midline even below each crossing.
  for(let z=-650;z<1300;z+=25){
    const wet=[];for(let x=-1400;x<-1050;x++)if(coastDistance(x,z)<0)wet.push(x);
    assert.ok(wet.length>=25&&wet.length<=85,'canal width '+z+': '+wet.length);
    assert.ok(wet.at(-1)-wet[0]+1===wet.length,'canal continuity '+z);
  }
});

test('new streets preserve the original road profiles and occupy buildable blocks',()=>{
  const base=createOfficialBasePaths();
  for(let i=0;i<base.roads.length;i++){
    const old=base.roads[i],parent=n.parents[i];assert.equal(parent.length,old.length);
    assert.deepEqual(parent.samples,old.samples);
  }
  const fresh=n.parents.filter(r=>r.infill);
  assert.ok(fresh.length>=1300);
  for(const road of fresh){
    assert.equal(road.width,6);assert.equal(road.sidewalk,1.6);
    assert.ok(Math.abs(road.samples.at(-1).y-road.samples[0].y)/road.length<=.113);
    for(const p of road.samples.filter(p=>p.s>15&&p.s<road.length-15)){
      assert.ok(isBuildingZone(urbanZoneAt(p.x,p.z)),road.id);
      assert.ok(coastDistance(p.x,p.z)>10,road.id);
    }
  }
  for(const node of n.nodes.filter(n=>n.infill))assert.ok(node.roads.length>=3);
});

test('junction fill stays inside the widest approach on the unbranched side',()=>{
  for(const node of n.nodes){
    if(node.roads.length<3)continue;
    const c=chunkAt(node.x,node.z),key=chunkKey(c.x,c.z);
    const asphalt=n.asphalt.get(key).find(e=>e.roadId==='node-'+node.id);
    const radius=p=>Math.hypot(p.x-node.x,p.z-node.z);
    const half=Math.max(...node.roads.map(r=>r.width/2));
    const outer=Math.max(...node.roads.map(r=>r.width/2+r.sidewalk));
    assert.ok(asphalt.polygon.every(p=>radius(p)<=half+1e-6));
    assert.ok(n.sidewalk.get(key).some(e=>e.polygon.length===24 &&
      e.polygon.every(p=>Math.abs(radius(p)-outer)<1e-6)));
  }
});
