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
  assert.equal(net.trafficJunctions.filter(j=>net.nodes[j.nodeId].phase2District).length,7);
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
