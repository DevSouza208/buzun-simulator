import test from 'node:test';
import assert from 'node:assert/strict';
import {MAP_SIZE,HALF_MAP,HEIGHT_SAMPLE_SPACING,OFFICIAL_SPAWNS,officialElevation,officialTerrainHeight,officialBiome,BIOMES,isOfficialLand,canDriveOfficial,stopAtOfficialBoundary,readMapSelection,getOfficialSpawn,officialColorAt} from '../src/official-map.js';
import {CHUNK_SIZE,sampleChunk,chunkCount} from '../src/chunks.js';

test('official map retains the 6 km square, metric chunk grid and test map default',()=>{
  assert.equal(MAP_SIZE,6000);assert.equal(HALF_MAP,3000);assert.equal(MAP_SIZE/CHUNK_SIZE,187.5);
  assert.equal(chunkCount(5),121);assert.equal(HEIGHT_SAMPLE_SPACING,23.4375);
  assert.deepEqual(readMapSelection(''),{id:'test',spawn:'south'});
  assert.deepEqual(readMapSelection('?map=official&spawn=island'),{id:'official',spawn:'island'});
  assert.deepEqual(readMapSelection('?map=unknown&spawn=unknown'),{id:'test',spawn:'south'});
});
test('all seven inspection points have dry and accessible terrain, including the island',()=>{
  for(const p of OFFICIAL_SPAWNS){
    assert.equal(canDriveOfficial(p),true,p.name);
    assert.ok(officialTerrainHeight(p.x,p.z)>.65,p.name);
    assert.equal(getOfficialSpawn(p.id).x,p.x);
  }
});
test('ocean, channel and mainland derive from the source geography; north rises above coast',()=>{
  assert.ok(officialElevation(-2925,0)<0);
  assert.ok(officialElevation(-1260,0)<0,'west canal');
  assert.ok(officialElevation(0,1387.5)>0);
  assert.ok(officialElevation(0,-1350)>officialElevation(0,1387.5));
  assert.equal(officialBiome(750,-2250),BIOMES.mountain);
  assert.equal(isOfficialLand(750,-2250),false);
  assert.equal(isOfficialLand(3001,0),false);
});
test('shared chunk edges and 1m physical triangles agree in the official map',()=>{
  const a=sampleChunk(14,9,officialElevation),b=sampleChunk(15,9,officialElevation);
  for(let z=0;z<=32;z++)assert.equal(a.heights[z*33+32],b.heights[z*33]);
  const x=460,z=300,u=.25,v=.35;
  const expected=officialElevation(x,z)+u*(officialElevation(x+1,z)-officialElevation(x,z))+v*(officialElevation(x,z+1)-officialElevation(x,z));
  assert.ok(Math.abs(officialTerrainHeight(x+u,z+v)-expected)<1e-9);
  assert.ok(officialColorAt(x,z).every(v=>Number.isFinite(v)&&v>=0&&v<=1));
});
test('water and inaccessible mountains stop movement without incrementing odometer',()=>{
  const old={x:225,z:1365,yaw:0,distance:42};
  const state={x:0,z:2925,yaw:0,distance:43,speed:5,yawRate:1,driveAcceleration:1};
  assert.equal(stopAtOfficialBoundary(state,old),true);
  assert.equal(state.x,old.x);assert.equal(state.z,old.z);assert.equal(state.speed,0);assert.equal(state.distance,42);
  assert.equal(stopAtOfficialBoundary(state,old),false);
});
