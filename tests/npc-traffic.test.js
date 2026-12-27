import test from 'node:test';
import assert from 'node:assert/strict';
import {getOfficialNetwork} from '../src/official-roads.js';
import {buildTrafficGraph,createTrafficSimulation,lanePose,TRAFFIC_LIMITS} from '../src/npc-traffic.js';
import {lightAt} from '../src/traffic.js';
import {chunkAt,chunkKey} from '../src/chunks.js';
import {pointInConvex} from '../src/road-surface.js';
import {worldKphToGameKph} from '../src/driving.js';
const network=getOfficialNetwork(),graph=buildTrafficGraph(network);
const asphalt=(x,z)=>{const c=chunkAt(x,z);return (network.asphalt.get(chunkKey(c.x,c.z))??[]).some(e=>pointInConvex(e.polygon,x,z));};
const seedRandom=()=>{let seed=42;return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);};

test('faixas possuem sentidos, velocidades, conexões pavimentadas e alça conectada',()=>{
  assert.ok(graph.lanes.length>45&&graph.turns.length>40);
  for(const l of graph.lanes){
    for(const t of [0,l.length/2,l.length]){
      const p=lanePose(l,t);assert.ok(asphalt(p.x,p.z),l.id);
      assert.ok(Number.isFinite(p.yaw));
    }
    assert.ok(Math.abs(worldKphToGameKph(l.limit*3.6)-TRAFFIC_LIMITS[l.road.kind])<.001);
  }
  for(const p of graph.turns){
    assert.ok(p.points.every(q=>[-.76,0,.76].every(d=>asphalt(q.x-q.tz*d,q.z+q.tx*d))));
    assert.ok(p.next.length);
  }
  const ramp=graph.lanes.find(l=>l.road.oneWay);
  assert.equal(ramp.dir,1);
  assert.ok(graph.lanes.some(l=>l.next.some(e=>e.to===ramp)));
  assert.equal(ramp.next[0].to.road.id,'road-2');
});

test('carro freia no vermelho, aguarda e avança no verde com seta na conversão',()=>{
  const lane=graph.lanes.find(l=>l.signal&&l.next.some(e=>e.to.kind==='turn'&&e.turn!==0)&&l.length>60);
  const edge=lane.next.find(e=>e.turn!==0),plan=lane.signal.plan,group=lane.signal.group;
  let red=0,green=0;while(lightAt(plan,group,red)!=='red')red++;while(lightAt(plan,group,green)!=='green')green++;
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const car=sim.addCar(lane,lane.length-45,12);car.planned=edge;car.decision=1e6;
  let signaled=false;
  for(let i=0;i<160;i++){sim.step(.1,null,red);signaled||=car.signal===edge.turn;}
  assert.equal(car.lane,lane);
  assert.ok(car.speed<.2&&lane.length-car.t>=2);
  assert.ok(signaled);
  for(let i=0;i<250;i++)sim.step(.1,null,green);
  assert.notEqual(car.lane,lane);
});

test('motoristas preservam distância, freiam para lombada e não ultrapassam limite',()=>{
  const original=graph.lanes.find(l=>l.length>150&&l.next.length);
  const lane={...original,humps:[65]};
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const car=sim.addCar(lane,12,0);car.decision=1e6;
  let slowed=false;for(let i=0;i<180;i++){sim.step(.1,null,0);if(car.lane===lane){
    assert.ok(car.speed<=lane.limit+.01);
    if(car.t>=62&&car.t<=68){slowed=true;assert.ok(worldKphToGameKph(car.speed*3.6)<15);}
  }}assert.ok(slowed);
  sim.clear();const lead=sim.addCar(lane,lane.length-6,0);lead.planned=null;lead.decision=1e6;
  const follow=sim.addCar(lane,lane.length-50,10);follow.planned=null;follow.decision=1e6;
  for(let i=0;i<180;i++)sim.step(.1,null,0);
  assert.ok(lead.t-follow.t>=3.8);
  assert.ok(follow.speed<.5&&lead.speed<.5);
});

test('simulação limitada, determinística e capaz de atravessar a praça sem acumular carros',()=>{
  const sim=createTrafficSimulation(graph,{maxCars:16,random:seedRandom()});
  const player={x:10,z:-555,yaw:0,speed:0};let turns=0,changes=0;
  for(let i=0;i<1800;i++){
    sim.update(.1,player,140,i*.1);
    assert.ok(sim.cars.length<=16);
    for(const c of sim.cars){
      assert.ok([c.x,c.z,c.yaw,c.speed].every(Number.isFinite));
      if(c.lane.kind==='turn'&&c.speed>1)turns++;
      if(c.change)changes++;
    }
  }
  assert.ok(turns>100&&changes>10);
  const before=sim.cars.map(c=>c.id);
  sim.update(.1,{x:750,z:0,yaw:0,speed:0},140,181);
  assert.ok(sim.cars.every(c=>!before.includes(c.id)));
  sim.clear();assert.equal(sim.cars.length,0);
});
