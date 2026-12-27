import test from 'node:test';
import assert from 'node:assert/strict';
import {getOfficialNetwork,getRoadMapSpawn,prepareOfficialRoadChunk,buildOfficialRoadChunk} from '../src/official-roads.js';
import {beachfrontLots,officialCityElevation,officialCityTerrainHeight} from '../src/official-city-layout.js';
import {createEdits,emptyEdits} from '../src/map-edits.js';
import {attachWalks} from '../src/walk-network.js';
import {streamPlan,chunkAt,chunkKey,finiteInstanceTransform} from '../src/chunks.js';
import {facade} from '../src/orla.js';
import {createRoadWorker} from '../src/road-worker-client.js';

const network=getOfficialNetwork();
const index=createEdits(beachfrontLots(network),network,emptyEdits()).index;
const terrain=(x,z)=>officialCityTerrainHeight(x,z,index,network);
attachWalks(network,index,terrain,(x,z)=>officialCityElevation(x,z,index,network));

for(const spawn of ['center','flores','luz'])test('fachadas e vias válidas na região '+spawn,()=>{
  const pose=getRoadMapSpawn(spawn,network);
  const c=chunkAt(pose.x,pose.z),plan=streamPlan(c.x,c.z,5,pose.yaw,0);
  let lots=0,parts=0;
  for(const {x,z} of plan.queue)for(const l of index.byChunk.get(chunkKey(x,z))??[]){
    lots++;
    if(l.model.modular)facade(l.model,(x,y,z,w,h,d,color,finish,pitch)=>{
      parts++;
      assert.ok(finiteInstanceTransform([l.x+x,l.base+y,l.z+z],[w,h,d],l.yaw,pitch));
    },l.shop);
  }
  assert.ok(lots>10&&parts>100);
  const road=buildOfficialRoadChunk(prepareOfficialRoadChunk(c.x,c.z,network));
  assert.ok(road?.asphalt.indices.length);
  for(const k of ['asphalt','sidewalk','white','yellow'])assert.ok(road[k].positions.every(Number.isFinite));
});

test('cache de vias reaproveita dados CPU e descarta após edição',()=>{
  const worker=createRoadWorker(network);
  const c=chunkAt(70,-200);
  const initial=worker.prepare(c.x,c.z);
  assert.ok(initial?.asphalt.indices.length);
  assert.strictEqual(worker.prepare(c.x,c.z),initial);
  worker.invalidate();
  const refreshed=worker.prepare(c.x,c.z);
  assert.notStrictEqual(refreshed,initial);
  assert.deepEqual(refreshed.asphalt,initial.asphalt);
  worker.dispose();
});

test('Praça da Luz conserva faixas transversais nas três avenidas, sem travessias em X',()=>{
  const plaza=network.nodes[3];
  const paint=[...new Set([...network.paint.values()].flat())];
  assert.ok(!paint.some(e=>e.roadId==='scramble'));
  for(const road of plaza.roads){
    assert.ok(paint.filter(e=>e.roadId===road.id&&e.polygon.some(p=>Math.hypot(p.x-plaza.x,p.z-plaza.z)<70)).length>10);
  }
  const cuts=[...new Set([...network.crossings.values()].flat())];
  assert.ok(!cuts.some(c=>c.half===4.1&&Math.hypot(c.x-plaza.x,c.z-plaza.z)<70));
  assert.ok(network.plans.find(p=>p.id===plaza.id)?.groups.includes('plaza-pedestrians'));
});
