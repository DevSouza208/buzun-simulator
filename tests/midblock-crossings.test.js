import test from 'node:test';
import assert from 'node:assert/strict';
import {getOfficialNetwork,pointAtRoad,officialRoadBase,officialRoadSurfaceHeight,prepareOfficialRoadChunk} from '../src/official-roads.js';
import {buildTrafficGraph,createTrafficSimulation} from '../src/npc-traffic.js';
import {lightAt} from '../src/traffic.js';
import {chunkAt,chunkKey} from '../src/chunks.js';
import {pointInConvex} from '../src/road-surface.js';
const network=getOfficialNetwork(),graph=buildTrafficGraph(network);
const signals=network.midblockCrossings.filter(c=>c.control==='signal');
const humps=network.midblockCrossings.filter(c=>c.control==='hump');
test('distribuição mista; ambos os sentidos dos faróis compartilham o ciclo e os postes ficam fora do asfalto',()=>{
  assert.equal(signals.length,3);assert.equal(humps.length,3);
  assert.equal(network.midblockCrossings.filter(c=>c.control==='plain').length,9);
  for(const c of signals){
    const roads=graph.lanes.filter(l=>l.crosswalkSignals.some(s=>s.id===c.id));
    assert.equal(roads.length,c.road.lanes*2);
    for(const {signal} of c.approaches){
      const k=chunkAt(signal.x,signal.z),key=chunkKey(k.x,k.z);
      assert.ok(!network.asphalt.get(key)?.some(p=>pointInConvex(p.polygon,signal.x,signal.z)));
      const data=prepareOfficialRoadChunk(k.x,k.z,network);
      assert.ok(data.signals.some(s=>s.nodeId===c.id&&s.x===signal.x&&s.z===signal.z));
    }
    assert.equal(lightAt(c.plan,c.group,-c.plan.offset),'green');
    assert.equal(lightAt(c.plan,c.group,33-c.plan.offset),'yellow');
    assert.equal(lightAt(c.plan,c.group,42-c.plan.offset),'red');
  }
  for(const c of humps){
    const p=pointAtRoad(c.road,c.humpS);
    assert.ok(officialRoadSurfaceHeight(p.x,p.z,network)-officialRoadBase(p.x,p.z,network)>.12);
    assert.equal(Math.abs(c.s-c.humpS),6);
    assert.ok(graph.lanes.some(l=>l.road===c.road&&l.humps.length));
  }
});
test('NPCs param antes da zebra no vermelho e retomam no verde, nos dois sentidos',()=>{
  for(const dir of [1,-1]){
    const lane=graph.lanes.find(l=>l.dir===dir&&l.crosswalkSignals.some(c=>c.t>45&&c.t<l.length-35));
    const cross=lane.crosswalkSignals.find(c=>c.t>45&&c.t<lane.length-35);
    const sim=createTrafficSimulation(graph,{random:()=>.2});
    const car=sim.addCar(lane,cross.t-35,10);car.decision=1e6;car.prepared=true;
    for(let i=0;i<160;i++)sim.step(.1,null,42-cross.plan.offset);
    assert.equal(car.lane,lane);assert.ok(Math.abs(car.t-cross.t)<.1&&car.speed<.1);
    for(let i=0;i<50;i++)sim.step(.1,null,10-cross.plan.offset);
    assert.ok(car.t>cross.t+5||car.lane!==lane);
  }
});
test('amarelo: passagem decidida no verde é mantida; amarelo visto primeiro causa parada',()=>{
  const lane=graph.lanes.find(l=>l.crosswalkSignals.some(c=>c.t>45&&c.t<l.length-35));
  const cross=lane.crosswalkSignals.find(c=>c.t>45&&c.t<lane.length-35);
  for(const greenFirst of [true,false]){
    const sim=createTrafficSimulation(graph,{random:()=>.2});
    const car=sim.addCar(lane,cross.t-12,9);car.decision=1e6;car.prepared=true;
    if(greenFirst)sim.step(.1,null,31.9-cross.plan.offset);
    for(let i=0;i<40;i++)sim.step(.1,null,33-cross.plan.offset);
    if(greenFirst)assert.ok(car.t>cross.t+5||car.lane!==lane);
    else assert.ok(car.t<=cross.t+.001&&car.speed<.2);
  }
});
