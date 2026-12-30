import test from 'node:test';
import assert from 'node:assert/strict';
import {getPhase2Plan,PHASE2_FRONTAGE,PHASE2_DISTRICTS,PHASE2_ACCESS_SPAWNS} from '../src/phase2-plan.js';
import {getOfficialNetwork,getRoadMapSpawn,isOfficialPaved} from '../src/official-roads.js';
import {readMapSelection} from '../src/official-map.js';
import {beachfrontLots,createOfficialCityIndex} from '../src/official-city-layout.js';
import {collidesWithCity} from '../src/city-layout.js';
test('approved concept persists 261 street segments, 2922 proposed lots and district names',()=>{
  const plan=getPhase2Plan();
  assert.equal(plan.status,'concept');
  assert.equal(plan.roads.length,261);
  assert.equal(plan.lots.length,2922);
  assert.equal(PHASE2_DISTRICTS.length,9);
  assert.ok(plan.roads.every(r=>r.points.length>=2&&r.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)&&p.z<=1000&&p.z>=-1000&&Math.abs(p.x)<1000)));
  assert.ok(plan.lots.every(l=>l.polygon.length===4));
  assert.equal(PHASE2_FRONTAGE.maxPartyWallGap,.05);
  assert.equal(PHASE2_FRONTAGE.fillResidualFrontageWithWall,true);
  assert.equal(PHASE2_FRONTAGE.allowCurvedLots,true);
});
test('validated expansion streets enter the graph; all seven entrances are paved',()=>{
  const net=getOfficialNetwork(),lots=beachfrontLots(net),index=createOfficialCityIndex(lots,net);
  assert.equal(net.roads.filter(r=>!r.phase2District&&!r.hillInfill).length,46);
  const added=net.roads.filter(r=>r.phase2District==='jardim-flores');
  assert.equal(added.length,34);
  assert.ok(net.roads.every(r=>!r.id.startsWith('phase2-road-')));
  assert.equal(net.trafficJunctions.filter(j=>net.nodes[j.nodeId].phase2District==='jardim-flores').length,6);
  assert.equal(added.filter(r=>r.entranceRamp).length,1);
  assert.ok(lots.filter(l=>l.roadId.startsWith('phase2-jardim-')).length>=500);
  for(const r of added){
    assert.equal(r.samples[0].y,net.nodes[r.a].y);
    assert.equal(r.samples.at(-1).y,net.nodes[r.b].y);
    for(let i=1;i<r.samples.length;i++)assert.ok(Math.abs(r.samples[i].y-r.samples[i-1].y)/(r.samples[i].s-r.samples[i-1].s)<.14);
  }
  assert.equal(PHASE2_ACCESS_SPAWNS.length,7);
  for(const entry of PHASE2_ACCESS_SPAWNS){
    assert.equal(readMapSelection('?map=official&spawn='+entry.id).spawn,entry.id);
    const pose=getRoadMapSpawn(entry.id,net);
    assert.ok(isOfficialPaved(pose.x,pose.z,net),entry.name+' must be paved');
    assert.ok(!collidesWithCity(index,pose.x,pose.z,pose.yaw),entry.name+' must be clear');
    assert.ok(Math.hypot(pose.x-entry.x,pose.z-entry.z)<80,entry.name+' must be close');
  }
});

test('Hibiscos joins Luz only in the direction of Orla; no signal, zebra or traffic interruption',async()=>{
  const {buildTrafficGraph,lanePose}=await import('../src/npc-traffic.js');
  const {pointAtRoad,officialDrivingHeight}=await import('../src/official-roads.js');
  const net=getOfficialNetwork(),r=net.roads.find(r=>r.id==='phase2-jardim-32'),main=net.roads.find(r=>r.id==='road-3');
  assert.ok(r.oneWay&&r.entranceRamp&&r.kind==='slip'&&r.width===4.2);
  assert.equal(r.to.roadId,main.id);
  assert.equal(r.to.dir,1);
  assert.ok(!net.trafficJunctions.some(j=>j.nodeId===r.b));
  assert.ok(!net.plans.some(p=>p.id===r.b));
  assert.ok(![...net.signalIndex.values()].flat().some(p=>p.nodeId===r.b));
  assert.ok(!main.junctionGaps.some(([a,b])=>a<r.to.s&&b>r.to.s));
  assert.ok(!net.midblockCrossings.some(c=>c.roadId===main.id&&Math.abs(c.s-r.to.s)<60));
  assert.ok(Number.isFinite(r.yieldS)&&!Number.isFinite(r.stopS));
  assert.ok([...net.stopIndex.values()].flat().some(p=>p.roadId===r.id&&p.kind==='yield'));
  assert.ok(r.samples.every(p=>isOfficialPaved(p.x,p.z,net)));
  const g=buildTrafficGraph(net),lanes=g.lanes.filter(l=>l.road.id===r.id);
  assert.equal(lanes.length,1);
  const lane=lanes[0],edge=lane.next[0];
  assert.equal(lane.dir,1);
  assert.equal(lane.next.length,1);
  assert.ok(edge.merge&&edge.to.road.id===main.id&&edge.to.dir===1&&edge.to.index===main.lanes-1);
  assert.ok(Number.isFinite(lane.yieldAt)&&!Number.isFinite(lane.stopAt));
  const a=lanePose(lane,lane.length),b=lanePose(edge.to,0);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.01&&a.tx*b.tx+a.tz*b.tz>.999);
  assert.ok(Math.abs(officialDrivingHeight(a.x,a.z,net)-officialDrivingHeight(b.x,b.z,net))<.01);
  const through=g.lanes.filter(l=>l.road.id===main.id&&l.dir===1&&Math.abs(l.endS-r.to.s)<.01);
  assert.equal(through.length,3);
  assert.ok(through.every(l=>l.next.some(e=>e.to.road.id===main.id&&e.to.index===l.index&&!e.merge)));
  assert.ok(g.turns.some(t=>t.next[0].to===lane));
  assert.ok(g.lanes.every(l=>l.next.length));
});

test('NPC waits at the ramp yield only when a faster mainline car is approaching',async()=>{
  const {buildTrafficGraph,createTrafficSimulation}=await import('../src/npc-traffic.js');
  const graph=buildTrafficGraph(getOfficialNetwork()),ramp=graph.lanes.find(l=>l.road.entranceRamp),exit=ramp.next[0].to;
  const main=graph.lanes.find(l=>l.road.id===exit.road.id&&l.dir===exit.dir&&l.index===exit.index&&Math.abs(l.endS-exit.startS)<.01);
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const entering=sim.addCar(ramp,ramp.yieldAt-8,6),through=sim.addCar(main,main.length-42,20);
  for(let i=0;i<16;i++)sim.step(.1,null,0);
  assert.ok(entering.lane===ramp&&entering.t<=ramp.yieldAt&&entering.speed<1);
  assert.ok(through.speed>15);
  for(let i=0;i<70;i++)sim.step(.1,null,0);
  assert.equal(entering.lane,exit);
  assert.ok(!entering.crash&&!through.crash);
  const free=createTrafficSimulation(graph,{random:()=>.2}),car=free.addCar(ramp,ramp.yieldAt-4,6);
  for(let i=0;i<60;i++){free.step(.1,null,0);assert.ok(car.speed>1);}
  assert.equal(car.lane,exit);
});
