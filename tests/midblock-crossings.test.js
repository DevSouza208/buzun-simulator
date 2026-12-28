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
  assert.equal(signals.length,11);assert.equal(humps.length,9);
  assert.equal(network.midblockCrossings.filter(c=>c.control==='plain').length,10);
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
    assert.ok(graph.lanes.some(l=>l.road.id===c.road.id&&l.humps.length));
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

test('avenidas longas recebem controle espaçado e apenas em trechos secos',async()=>{
  const {isOfficialLand,coastDistance}=await import('../src/official-map.js');
  const roads=network.roads.filter(r=>['diagonal','arterial'].includes(r.kind)&&r.length>=400);
  for(const road of roads){
    const sites=network.midblockCrossings.filter(c=>c.road===road);
    assert.ok(sites.some(c=>c.control==='signal'),road.id);
    assert.ok(sites.some(c=>c.control==='hump'),road.id);
    const stations=sites.map(c=>c.s).sort((a,b)=>a-b);
    for(let i=1;i<stations.length;i++)assert.ok(stations[i]-stations[i-1]>=130);
    for(const c of sites){
      assert.ok(c.s>=70&&c.s<=road.length-70);
      for(const off of [-30,0,30]){
        const p=pointAtRoad(road,c.s+off);
        for(const side of [-1,0,1]){
          const d=side*(road.width/2+1.2),x=p.x-p.tz*d,z=p.z+p.tx*d;
          assert.ok(isOfficialLand(x,z)&&coastDistance(x,z)>6);
        }
      }
      const p=pointAtRoad(road,c.s),chunk=chunkAt(p.x,p.z);
      const prepared=prepareOfficialRoadChunk(chunk.x,chunk.z,network);
      assert.ok(prepared.segs.some(seg=>seg.road.id===road.id&&seg.road.crosswalkStations.includes(c.s)));
    }
  }
});
