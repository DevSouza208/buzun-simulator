import test from 'node:test';
import assert from 'node:assert/strict';
import {SUBURB} from '../src/suburb.js';
import {getOfficialNetwork,pointAtRoad,getRoadMapSpawn} from '../src/official-roads.js';
import {beachfrontLots,createOfficialCityIndex,intersectsRoad} from '../src/official-city-layout.js';
import {buildTrafficGraph} from '../src/npc-traffic.js';
import {suburbanModels,residentialFacade} from '../src/residential.js';
import {collidesWithCity} from '../src/city-layout.js';
import {intersectConvex} from '../src/road-surface.js';
const net=getOfficialNetwork(),lots=beachfrontLots(net),index=createOfficialCityIndex(lots,net);
test('Vila das Enseadas follows the two rows and three connections in the sketch',()=>{
  const roads=net.roads.filter(r=>r.suburb);
  assert.equal(roads.length,13);
  assert.equal(net.trafficJunctions.filter(j=>net.nodes[j.nodeId].suburb).length,3);
  assert.ok(roads.every(r=>r.width===7.2&&r.lanes===1));
  assert.equal(roads.filter(r=>r.samples[0].z===r.samples.at(-1).z).length,6);
  for(const z of SUBURB.rows.slice(1))assert.equal(roads.filter(r=>r.samples[0].z===z&&r.samples.at(-1).z===z).length,3);
  const graph=buildTrafficGraph(net);
  assert.ok(graph.lanes.every(l=>l.next.length));
  assert.ok(net.humps.some(h=>roads.some(r=>r.id===h.roadId)));
  const p=getRoadMapSpawn('bairro',net);
  assert.ok(Math.abs(p.z+112)<4&&!collidesWithCity(index,p.x,p.z,p.yaw));
});
test('compact urban homes meet sidewalks and do not overlap roads or other lots',()=>{
  const homes=lots.filter(l=>l.model.suburban);
  assert.ok(homes.length>400);
  for(const l of homes){
    assert.ok(!intersectsRoad(l.lotPolygon,net));
    assert.equal(index.accessFor(l).length,1);
    const r=net.roads[l.roadIndex],p=pointAtRoad(r,l.s);
    const gap=Math.hypot(p.x-l.x,p.z-l.z)-l.depth/2-r.width/2-r.sidewalk;
    assert.ok(Math.abs(gap-.18)<.03);
  }
  for(let i=0;i<lots.length;i++)for(let j=i+1;j<lots.length;j++)
    assert.equal(intersectConvex(lots[i].lotPolygon,lots[j].lotPolygon).length,0);
  for(const model of suburbanModels){
    const parts=[];residentialFacade(model,(...args)=>parts.push(args));
    assert.ok(parts.length>10&&parts.length<45);
    for(const [x,y,z,w,h,d] of parts)assert.ok([x,y,z,w,h,d].every(Number.isFinite)&&w>0&&h>0&&d>0&&y+h/2<=model.height+.02);
  }
});
test('coastal frontage gaps shrink and illuminated corner infill avoids the ring',()=>{
  const coast=lots.filter(l=>l.roadId==='road-0'&&l.model.id.startsWith('orla-')).sort((a,b)=>a.x-b.x);
  const gaps=coast.slice(1).map((l,i)=>l.bounds.minX-coast[i].bounds.maxX);
  assert.ok(gaps.filter(g=>g<.4).length>=gaps.length*.85);
  const corner=lots.filter(l=>l.id.includes('plaza-corner-'));
  assert.ok(corner.length>=6&&corner.every(l=>l.plazaLighting&&!intersectsRoad(l.lotPolygon,net)));
});

test('Rua das Enseadas is continuously built on both sides, including the former sparse eastern half',()=>{
  for(const road of net.roads.filter(r=>r.residentialStreet)){
    for(const side of [-1,1]){
      const row=lots.filter(l=>l.roadId===road.id&&l.side===side&&l.model.residentialKind).sort((a,b)=>a.s-b.s);
      assert.ok(row.every(l=>l.model.suburban),road.id+' old isolated houses');
      assert.ok(row.reduce((sum,l)=>sum+l.width,0)>road.length*.80,road.id+' coverage '+side);
      const gaps=row.slice(1).map((l,i)=>l.s-l.width/2-row[i].s-row[i].width/2);
      assert.ok(gaps.filter(g=>g<.75).length>=gaps.length*.90,road.id+' gaps '+side);
    }
  }
  const corners=lots.filter(l=>l.roadId==='road-2'&&Math.abs(l.s-59)<32);
  assert.equal(corners.length,4);
  assert.ok(corners.every(l=>!intersectsRoad(l.lotPolygon,net)));
  assert.ok(corners.some(l=>l.width>=25));
});

test('padaria fecha o lote vazio na esquina oeste da Orla com Flores',()=>{
  const bakery=lots.find(l=>l.id==='official-lot-padaria-flores');
  const left=lots.find(l=>l.id==='official-lot-48');
  assert.ok(bakery&&left);
  assert.ok(bakery.model.cornerShop&&bakery.width*bakery.depth>350);
  assert.ok(bakery.bounds.minX-left.bounds.maxX>=0&&bakery.bounds.minX-left.bounds.maxX<.3);
  assert.ok(bakery.bounds.minZ>=-30.1);
  assert.equal(intersectsRoad(bakery.lotPolygon,net),false);
  assert.ok(lots.every(q=>q===bakery||!intersectConvex(q.lotPolygon,bakery.lotPolygon).length));
  assert.equal(index.accessFor(bakery).length,1);
});

test('service corridors are screened at the street without obstructing roads or existing lot access',()=>{
  const walls=index.closures.filter(p=>p.solid);
  assert.ok(walls.length>=15);
  for(const side of [-1,1]){
    const corner=walls.find(p=>p.roadId==='road-2'&&Math.sign(p.x-70)===side&&p.z<-27&&p.z>-35);
    assert.ok(corner&&corner.w>4&&corner.h>=2.6);
  }
  for(const p of walls){
    const solid=[...index.collisionChunks.values()].flat().find(q=>q.closure&&q.x===p.x&&q.z===p.z&&q.solid);
    assert.ok(solid);
    assert.equal(intersectsRoad(solid.polygon,net),false);
    assert.ok(index.closures.some(q=>!q.solid&&q.roadId===p.roadId&&Math.hypot(q.x-p.x,q.z-p.z)<.25));
  }
  assert.ok(index.closures.some(p=>p.threshold));
});

test('street pockets bring greenery, seating and snack carts without taking public footways',()=>{
  const pockets=index.streetPockets;
  assert.ok(pockets.length>150&&pockets.length<500);
  const parts=[...index.siteChunks.values()].flat().filter(p=>p.pocket);
  for(const kind of ['cart','garden','tree','bench','flowers'])assert.ok(pockets.some(p=>p.kind===kind));
  for(const road of net.roads.filter(r=>r.name==='Rua das Oliveiras')){
    assert.ok(pockets.filter(p=>p.roadId===road.id).length>=4);
  }
  for(const p of pockets){
    assert.equal(intersectsRoad(p.polygon,net),false);
    assert.ok(!lots.some(l=>intersectConvex(l.lotPolygon,p.polygon).length));
    assert.ok(parts.some(q=>q.pocket===p.id));
  }
  for(const p of parts.filter(p=>p.solid)){
    const solid=[...index.collisionChunks.values()].flat().find(q=>q.pocket===p.pocket&&q.x===p.x&&q.z===p.z&&q.solid);
    assert.ok(solid);
    assert.equal(intersectsRoad(solid.polygon,net),false);
  }
  for(const p of pockets.filter(p=>p.kind==='cart'))assert.ok(parts.some(q=>q.pocket===p.id&&q.shape==='cone'));
});

test('a few random yards have permanent trees between the pedestrian and garage gates',()=>{
  const houses=lots.filter(l=>l.model.suburban),trees=houses.filter(l=>l.model.yardTree);
  assert.ok(trees.length>25&&trees.length<houses.length*.20);
  assert.ok(trees.some(l=>l.roadId==='road-13'));
  for(const l of trees){
    const t=l.model.yardTree,w=l.width;
    const doorRight=-w*.29+Math.min(1.08,w*.24)/2,gateLeft=-w*.04;
    assert.ok(t.x-t.planter/2>doorRight&&t.x+t.planter/2<gateLeft);
    assert.ok(t.z-1.2*t.size>l.depth/2-3.7&&t.z+1.2*t.size<l.depth/2);
    const parts=[];residentialFacade(l.model,(...args)=>parts.push(args));
    assert.equal(parts.filter(p=>p[9]==='crown').length,3);
  }
  const regenerated=beachfrontLots(net).filter(l=>l.model.yardTree);
  assert.deepEqual(regenerated.map(l=>[l.id,l.model.yardTree]),trees.map(l=>[l.id,l.model.yardTree]));
});

test('corner facades have street-facing windows, while shared party walls remain plain',()=>{
  const corners=lots.filter(l=>l.model.streetSides);
  assert.ok(corners.length>=20&&corners.length<60);
  for(const l of corners){
    const parts=[];residentialFacade(l.model,(...args)=>parts.push(args));
    for(const {side,windows} of l.model.streetSides){
      assert.ok(windows.length>0);
      assert.ok(parts.some(p=>Math.sign(p[0])===side&&Math.abs(p[0])>l.width/2&&p[7]===1));
    }
  }
  assert.ok(index.streetPockets.filter(p=>p.kind==='bench').length<20);
  assert.ok(index.streetPockets.some(p=>p.kind==='wallgarden'));
});

test('Morro do Mirante has a connected, narrow, curved street network and stepped affordable homes',()=>{
  const roads=net.roads.filter(r=>r.hill),homes=lots.filter(l=>l.model.hill);
  assert.equal(roads.length,19);
  assert.ok(roads.every(r=>r.width===4.6&&r.sidewalk===1.4&&r.lanes===1));
  assert.ok(roads.every(r=>r.length>Math.hypot(r.samples[0].x-r.samples.at(-1).x,r.samples[0].z-r.samples.at(-1).z)+.5));
  assert.ok(roads.every(r=>Math.abs(r.samples.at(-1).y-r.samples[0].y)/r.length<.13));
  const entries=roads.filter(r=>net.nodes[r.a].suburb||net.nodes[r.b].suburb);
  assert.equal(entries.length,2);
  for(const road of roads)for(const [id,p] of [[road.a,road.samples[0]],[road.b,road.samples.at(-1)]])
    assert.ok(Math.abs(p.y-net.nodes[id].y)<1e-8);
  assert.ok(homes.length>600&&homes.every(l=>l.width<=6.2&&l.depth<=10.5&&l.bottom<l.pad-2));
  assert.ok(new Set(homes.map(l=>l.model.floors)).size===3);
  assert.ok(Math.max(...homes.map(l=>l.pad))-Math.min(...homes.map(l=>l.pad))>18);
  for(const l of homes){
    const parts=[];residentialFacade(l.model,(...args)=>parts.push(args));
    assert.ok(parts.length>=8&&parts.every(([x,y,z,w,h,d])=>[x,y,z,w,h,d].every(Number.isFinite)&&w>0&&h>0&&d>0&&y+h/2<=l.model.height+.02));
  }
  const p=getRoadMapSpawn('morro',net);
  assert.ok(p.z<-235&&!collidesWithCity(index,p.x,p.z,p.yaw));
});
