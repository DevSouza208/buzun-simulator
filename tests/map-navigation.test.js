import test from 'node:test';
import assert from 'node:assert/strict';
import {mapView,zoomMap,chooseTeleport} from '../src/map-navigation.js';
import {getOfficialNetwork,canDriveRoadMap,getRoadMapSpawn,isRoadMapPassable,prepareOfficialRoadChunk,buildOfficialRoadChunk,officialRoadChunk} from '../src/official-roads.js';
import {VEHICLE_CATALOG} from '../src/vehicle-catalog.js';
import {chunkAt} from '../src/chunks.js';
import {DEFAULT_BINDINGS,normalizeBindings,assignBinding} from '../src/bindings.js';
const n=getOfficialNetwork(),vehicle=VEHICLE_CATALOG[0];

test('world and screen transforms preserve coordinates on portrait and landscape',()=>{
  for(const [w,h] of [[390,700],[1200,680],[180,180]]){
    const v=mapView(w,h,1000,-2000,8000);
    for(const [x,z] of [[0,0],[-4000,-4000],[4000,4000],[1200,-2350]]){
      const p=v.toScreen(x,z),q=v.toWorld(p.x,p.y);
      assert.ok(Math.abs(q.x-x)<1e-8&&Math.abs(q.z-z)<1e-8);
    }
    const anchor=v.toWorld(60,90),zoom=zoomMap(v,60,90,3,80,16000),next=mapView(w,h,zoom.x,zoom.z,zoom.span);
    const pos=next.toWorld(60,90);assert.ok(Math.hypot(pos.x-anchor.x,pos.z-anchor.z)<1e-8);
    assert.equal(zoomMap(v,60,90,10000,80,16000).span,80);
  }
});

test('teleport chooses a safe nearby lane aligned to movement, not a building or ocean',()=>{
  const road={width:7.2,lanes:1,samples:[{x:0,z:-50},{x:0,z:50}]};
  const pose=chooseTeleport({x:1.1,z:4,roads:[road],valid:()=>true});
  assert.equal(pose.x,1.8);assert.equal(pose.z,4);assert.ok(Math.abs(pose.yaw)<1e-8);
  assert.equal(chooseTeleport({x:20,z:4,roads:[road],valid:()=>false}),null);
  assert.deepEqual(chooseTeleport({x:30,z:4,yaw:.5,roads:[road],valid:()=>true}),{x:30,z:4,yaw:.5});
  const valid=p=>canDriveRoadMap(p,vehicle,n);
  assert.equal(chooseTeleport({x:-3900,z:0,roads:n.roads,valid}),null);
  for(const id of ['south','canal','center','west','north','northeast','island']){
    const s=getRoadMapSpawn(id,n),dest=chooseTeleport({...s,roads:n.roads,valid});
    assert.ok(dest&&valid(dest),id);assert.ok(Math.hypot(dest.x-s.x,dest.z-s.z)<10,id);
  }
  const bridge=n.roads.flatMap(r=>r.samples).find(p=>isRoadMapPassable(p.x,p.z,n)&&!canDriveRoadMap({...p,x:p.x+50,yaw:0},vehicle,n));
  if(bridge){const dest=chooseTeleport({...bridge,roads:n.roads,valid});assert.ok(dest&&valid(dest));}
});

test('only the requested chunk is serialized for the worker; geometry equals local build',()=>{
  const p=getRoadMapSpawn('south',n),c=chunkAt(p.x,p.z);
  const input=prepareOfficialRoadChunk(c.x,c.z,n);
  assert.ok(input.heights instanceof Float64Array);
  assert.equal(input.heights.length,33**2);assert.ok(input.segs.every(s=>!('samples' in s.road)));
  const transferred=structuredClone(input,{transfer:[input.heights.buffer]});
  assert.equal(input.heights.byteLength,0);
  const worker=buildOfficialRoadChunk(transferred),sync=officialRoadChunk(c.x,c.z,n);
  for(const k of ['asphalt','sidewalk','white','yellow'])assert.deepEqual(worker[k],sync[k]);
});
test('map defaults to M, supports user remapping, and preserves old bindings',()=>{
  assert.deepEqual(DEFAULT_BINDINGS.keyboard.map,['key:KeyM',null]);
  assert.deepEqual(DEFAULT_BINDINGS.gamepad.map,['button:8',null]);
  const old=normalizeBindings({keyboard:{accelerate:['key:KeyT']}});
  assert.equal(old.keyboard.accelerate[0],'key:KeyT');assert.equal(old.keyboard.map[0],'key:KeyM');
  const result=assignBinding(old,'keyboard','map',0,'key:KeyU');assert.ok(result.ok);assert.equal(result.bindings.keyboard.map[0],'key:KeyU');
});
