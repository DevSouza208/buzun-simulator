import test from 'node:test';
import assert from 'node:assert/strict';
import {SUBURB} from '../src/suburb.js';
import {getOfficialNetwork,pointAtRoad,getRoadMapSpawn} from '../src/official-roads.js';
import {beachfrontLots,createOfficialCityIndex,intersectsRoad} from '../src/official-city-layout.js';
import {buildTrafficGraph} from '../src/npc-traffic.js';
import {suburbanModels,residentialFacade} from '../src/residential.js';
import {collidesWithCity,rectangle} from '../src/city-layout.js';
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
    assert.equal(index.accessFor(l).length,l.model.throughHouse||l.model.rearUpper?2:1);
    const r=net.roads[l.roadIndex],p=pointAtRoad(r,l.s);
    const gap=Math.hypot(p.x-l.x,p.z-l.z)-l.depth/2-r.width/2-r.sidewalk;
    assert.ok(Math.abs(gap-(l.model.terminalHouse?3+.18-r.width/2:.18))<.03);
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
      const added=net.trafficJunctions.filter(j=>j.roadId===road.id&&net.nodes[j.nodeId].phase2District);
      const available=road.length-(side===-1?added.reduce((sum,j)=>sum+j.gap*2,0):0);
      assert.ok(row.reduce((sum,l)=>sum+l.width,0)>available*.80,road.id+' coverage '+side);
      const gaps=row.slice(1).flatMap((l,i)=>{const a=row[i].s+row[i].width/2,b=l.s-l.width/2;return added.some(j=>a<j.s+j.gap&&b>j.s-j.gap)?[]:[b-a];});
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
  const original=pockets.filter(p=>!p.roadId?.startsWith('phase2-jardim-'));
  assert.ok(original.length>150&&original.length<500);
  // Jardim now deliberately uses leftover frontage for houses/walls, not random landscaping.
  assert.ok(pockets.length>original.length);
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
  const original=corners.filter(l=>!l.roadId.startsWith('phase2-jardim-'));
  assert.ok(original.length>=20&&original.length<60);
  assert.ok(corners.length-original.length+lots.filter(l=>l.model.cornerFaces?.length&&l.roadId.startsWith("phase2-jardim-")).length>10);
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
  const roads=net.roads.filter(r=>r.hill&&!r.pedestrian),homes=lots.filter(l=>l.model.hill);
  assert.equal(roads.filter(r=>!r.hillInfill).length,19);
  assert.equal(roads.filter(r=>r.hillInfill).length,6);
  assert.ok(roads.every(r=>r.width===4.6&&r.sidewalk===1.4&&r.lanes===1));
  assert.ok(roads.filter(r=>!r.hillInfill).every(r=>r.length>Math.hypot(r.samples[0].x-r.samples.at(-1).x,r.samples[0].z-r.samples.at(-1).z)+.5));
  assert.ok(roads.every(r=>Math.abs(r.samples.at(-1).y-r.samples[0].y)/r.length<.13));
  const entries=roads.filter(r=>net.nodes[r.a].suburb||net.nodes[r.b].suburb);
  assert.equal(entries.length,2);
  for(const road of roads)for(const [id,p] of [[road.a,road.samples[0]],[road.b,road.samples.at(-1)]])
    assert.ok(Math.abs(p.y-net.nodes[id].y)<1e-8);
  assert.ok(homes.length>600&&homes.every(l=>(l.model.terminalHouse||l.model.throughHouse||l.model.irregular||l.width<=6.2&&l.depth<=10.5)&&l.bottom<l.pad-2));
  assert.ok(new Set(homes.map(l=>l.model.floors)).size===3);
  assert.ok(Math.max(...homes.map(l=>l.pad))-Math.min(...homes.map(l=>l.pad))>18);
  for(const l of homes){
    const parts=[];residentialFacade(l.model,(...args)=>parts.push(args));
    assert.ok(parts.length>=8&&parts.every(([x,y,z,w,h,d])=>[x,y,z,w,h,d].every(Number.isFinite)&&w>0&&h>0&&d>0&&y+h/2<=l.model.height+.02));
  }
  const p=getRoadMapSpawn('morro',net);
  assert.ok(p.z<-235&&!collidesWithCity(index,p.x,p.z,p.yaw));
});

import {attachWalks,walkContacts} from '../src/walk-network.js';
import {officialCityElevation,officialCityTerrainHeight} from '../src/official-city-layout.js';
import {prepareOfficialRoadChunk,buildOfficialRoadChunk} from '../src/official-roads.js';
import {localToWorld} from '../src/city-access.js';
import {pointInConvex} from '../src/road-surface.js';
import {chunkKey,CHUNK_SIZE} from '../src/chunks.js';
test('hill entrances use flat concrete terraces without changing the street-side curb',()=>{
  const elevation=(x,z)=>officialCityElevation(x,z,index,net);
  attachWalks(net,index,(x,z)=>officialCityTerrainHeight(x,z,index,net),elevation);
  const homes=lots.filter(l=>l.model.hill),chunks=new Map();
  let checked=0,steps=0;
  for(const l of homes.filter((_,i)=>i%13===0)){
    const p=localToWorld(l,0,l.depth/2+.35),cx=Math.floor(p.x/CHUNK_SIZE),cz=Math.floor(p.z/CHUNK_SIZE),key=chunkKey(cx,cz);
    if(!chunks.has(key)){
      const input=prepareOfficialRoadChunk(cx,cz,net),mesh=buildOfficialRoadChunk(input).sidewalk;
      assert.ok(mesh.positions.every(Number.isFinite));
      chunks.set(key,{input,contact:walkContacts(mesh)});
    }
    const {input,contact}=chunks.get(key);
    if(!input.terraces.some(t=>t.lotId===l.id&&pointInConvex(t.polygon,p.x,p.z)))continue;
    const expected=l.base+.015;
    assert.ok(Math.abs(contact(p.x,p.z)-expected)<1e-6);
    assert.ok(officialCityTerrainHeight(p.x,p.z,index,net)<expected);
    for(const t of input.terraces)for(const road of input.all)assert.equal(intersectConvex(t.polygon,road.polygon).length,0);
    const road=net.roads[l.roadIndex],s=pointAtRoad(road,l.s),q={x:s.x-s.tz*l.side*(road.width/2+.25),z:s.z+s.tx*l.side*(road.width/2+.25)};
    if(Math.floor(q.x/32)===cx&&Math.floor(q.z/32)===cz){
      assert.ok(!input.terraces.some(t=>pointInConvex(t.polygon,q.x,q.z)));
      const curb=contact(q.x,q.z);
      if(Number.isFinite(curb)&&Math.abs(curb-expected)>.10)steps++;
    }
    checked++;
  }
  assert.ok(checked>40,'terraces checked: '+checked);
  assert.ok(steps>5,'height changes checked: '+steps);
});


test('hill intersections have no curb faces inside asphalt and paint stays on the road',()=>{
  const elevation=(x,z)=>officialCityElevation(x,z,index,net);
  attachWalks(net,index,(x,z)=>officialCityTerrainHeight(x,z,index,net),elevation);
  const ids=new Set(net.roads.filter(r=>r.hill).map(r=>r.id));
  let chunks=0,walls=0,paint=0;
  for(const [key,segments] of net.segments){
    if(!segments.some(s=>ids.has(s.road.id)))continue;
    const [cx,cz]=key.split(',').map(Number);
    const input=prepareOfficialRoadChunk(cx,cz,net);
    const mesh=buildOfficialRoadChunk(input);
    const onRoad=(x,z)=>input.all.some(e=>pointInConvex(e.polygon,x,z));
    const {positions,indices}=mesh.sidewalk;
    for(let i=0;i<indices.length;i+=3){
      const points=indices.slice(i,i+3).map(j=>positions.slice(j*3,j*3+3));
      const [a,b,c]=points;
      const area=Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]));
      if(area>1e-8)continue;
      const [u,v]=[[a,b],[a,c],[b,c]].sort(([p,q],[r,s])=>Math.hypot(s[0]-r[0],s[2]-r[2])-Math.hypot(q[0]-p[0],q[2]-p[2]))[0];
      const length=Math.hypot(v[0]-u[0],v[2]-u[2]);
      if(length<1e-5)continue;
      const x=(u[0]+v[0])/2,z=(u[2]+v[2])/2,dx=(v[2]-u[2])*.003/length,dz=(u[0]-v[0])*.003/length;
      assert.ok(!(onRoad(x+dx,z+dz)&&onRoad(x-dx,z-dz)), 'curb within asphalt at '+x+','+z);
      walls++;
    }
    for(const layer of [mesh.white,mesh.yellow]){
      for(let i=0;i<layer.indices.length;i+=3){
        const pts=layer.indices.slice(i,i+3).map(j=>layer.positions.slice(j*3,j*3+3));
        const x=pts.reduce((s,p)=>s+p[0],0)/3,z=pts.reduce((s,p)=>s+p[2],0)/3;
        assert.ok(onRoad(x,z),'marking outside asphalt at '+x+','+z);
        paint++;
      }
    }
    chunks++;
  }
  assert.ok(chunks>50&&walls>1000&&paint>10);
});

import {miranteFacade,miranteLandmarks} from '../src/mirante-landmarks.js';
test('community landmarks have accessible parcels, real court fencing and valid instanced geometry',()=>{
  const sites=lots.filter(l=>l.model.landmark&&l.model.id.startsWith('mirante-'));
  assert.equal(sites.length,miranteLandmarks.length);
  for(const lot of sites){
    assert.ok(!intersectsRoad(lot.lotPolygon,net));
    assert.equal(index.accessFor(lot).length,1,lot.id);
    assert.ok(net.roads[lot.roadIndex].hill);
    const parts=[];
    miranteFacade(lot.model,(...args)=>parts.push(args));
    assert.ok(parts.length>10);
    for(const [x,y,z,w,h,d] of parts)assert.ok([x,y,z,w,h,d].every(Number.isFinite)&&w>0&&h>0&&d>0);
  }
  const court=sites.find(l=>l.model.landmark==='court');
  assert.ok(court.collisionParts.length>=5);
  assert.ok(!court.collisionParts.some(p=>pointInConvex(p.polygon,court.x,court.z)));
  const gate=localToWorld(court,0,court.depth/2-.12);
  assert.ok(!court.collisionParts.some(p=>pointInConvex(p.polygon,gate.x,gate.z)));
});
test('Ipês has a denser mixed-use commercial approach without occupying the road',()=>{
  const infill=lots.filter(l=>l.id.includes('ipes-miolo'));
  assert.ok(infill.length>=20,'new lots: '+infill.length);
  for(const lot of infill){
    assert.equal(net.roads[lot.roadIndex].name,'Avenida dos Ipês');
    assert.ok(!intersectsRoad(lot.lotPolygon,net));
    assert.ok(lot.model.floors>=2&&lot.model.floors<=5);
  }
});

test('Mirante infill creates inhabited narrow dead-end streets with straight ends',()=>{
  const roads=net.roads.filter(r=>r.hillInfill&&!r.pedestrian),graph=buildTrafficGraph(net);
  assert.equal(roads.length,6);
  for(const r of roads){
    const start=net.nodes[r.a],end=net.nodes[r.b];
    assert.ok(start.residentialJunction?.road.hill&&end.culdesac&&!end.turnaround);
    assert.ok(net.trafficJunctions.some(j=>j.nodeId===r.a));
    const homes=lots.filter(l=>l.roadId===r.id);
    for(const side of [-1,1])assert.ok(homes.filter(l=>l.side===side).length>=3);
    for(const l of homes)assert.ok(index.accessFor(l).length&&!intersectsRoad(l.lotPolygon,net));
    const lanes=graph.lanes.filter(l=>l.road.id===r.id);
    assert.equal(lanes.length,0); // NPCs stay on connected roads; player reverses.
    const caps=[...new Set([...net.asphalt.values()].flat())].filter(e=>e.roadId==='node-'+end.id);
    assert.ok(caps.length&&caps.every(e=>e.polygon.length===4));
    assert.ok(![...net.paint.values()].flat().some(e=>e.roadId==='turnaround:'+r.id));
    assert.ok(!collidesWithCity(index,end.x,end.z,0));
  }
  assert.ok(index.closures.some(p=>p.solid&&p.stepped));
});

test('Mirante preserves court and fills slopes with split-level and terminal houses',()=>{
  const court=lots.find(l=>l.model.landmark==='court');
  assert.ok(Math.abs(court.x+374.06424895858635)<1e-8&&Math.abs(court.z+245.70636726313927)<1e-8&&Math.abs(court.pad-22.065)<1e-8);
  assert.ok(lots.filter(l=>l.model.terminalHouse).length>=4);
  const split=lots.filter(l=>l.model.splitLevel);
  assert.ok(split.length>40);
  const through=lots.filter(l=>l.model.throughHouse);
  assert.ok(through.some(l=>l.x<-440));
  assert.ok(through.every(l=>index.accessFor(l).length===2));
  assert.ok(lots.some(l=>l.model.hill&&l.depth<=5.2));
  for(const l of split){
    const parts=[];residentialFacade(l.model,(...args)=>parts.push(args));
    assert.ok(parts.some(p=>p[1]<0&&p[6]===0x405761));
  }
});


test('Mirante pedestrian alleys join streets and court without vehicular asphalt; woodland preserves accesses',()=>{
  const court=lots.find(l=>l.model.landmark==='court'),ways=net.pedestrianWays.filter(r=>!r.encosta);
  assert.equal(ways.length,3);
  const gate=localToWorld(court,-court.width/2+.12,-6),path=ways.find(r=>r.id==='mirante-viela-quadra');
  assert.ok(!court.collisionParts.some(p=>pointInConvex(p.polygon,gate.x,gate.z)));
  assert.ok(Math.hypot(path.samples.at(-1).x-gate.x,path.samples.at(-1).z-gate.z)<.6);
  assert.ok(lots.some(l=>l.roadId==='mirante-infill-2'&&l.model.terminalHouse));
  const homes=lots.filter(l=>l.roadId==='mirante-viela-sol');
  assert.ok(homes.filter(l=>l.side===1).length>=8&&homes.filter(l=>l.side===-1).length>=8);
  assert.ok(homes.some(l=>l.model.splitLevel));
  for(const l of homes)assert.ok(index.accessFor(l).length);
  for(const r of ways){
    const p=pointAtRoad(r,r.length*.5),key=chunkKey(Math.floor(p.x/CHUNK_SIZE),Math.floor(p.z/CHUNK_SIZE));
    assert.ok(net.sidewalk.get(key).some(e=>pointInConvex(e.polygon,p.x,p.z)));
    assert.ok(!net.asphalt.get(key)?.some(e=>pointInConvex(e.polygon,p.x,p.z)));
  }
  assert.ok(index.miranteTrees.length>=10);
  assert.ok(index.miranteTrees.some(t=>t.species==='ipe')&&index.miranteTrees.some(t=>t.species==='amoreira'));
  assert.ok(index.miranteTrees.every(t=>!intersectsRoad(t.polygon,net)));
});

test('Mirante fills irregular roadside parcels with collidable street-facing homes',()=>{
  const fitted=lots.filter(l=>l.model.irregular);
  assert.ok(fitted.length>=40);
  assert.ok(fitted.filter(l=>l.polygon.length!==4).length>=20);
  assert.ok(fitted.some(l=>l.x>-85&&l.z<-280));
  assert.ok(fitted.every(l=>index.accessFor(l).length===1&&!intersectsRoad(l.polygon,net)));
  assert.ok(index.closures.some(p=>p.solid&&p.terminalClosure));
  const alley=lots.filter(l=>l.roadId==='mirante-viela-alto');
  assert.ok(alley.length>=4&&alley.every(l=>index.accessFor(l).length));
});

test('terminal homes have different heights, colours and roof styles',()=>{
  const terminal=lots.filter(l=>l.model.terminalHouse);
  assert.ok(new Set(terminal.map(l=>l.model.wall)).size>=4);
  assert.ok(new Set(terminal.map(l=>l.model.floors)).size>=2);
  assert.ok(new Set(terminal.map(l=>l.model.style%3)).size>=2);
});
test('hillside terrain cannot break through the asphalt on curved edges',async()=>{
  const {officialRoadBase}=await import('../src/official-roads.js');
  for(const r of net.roads.filter(r=>r.hill&&!r.pedestrian))for(let s=2;s<r.length-2;s+=4){
    const p=pointAtRoad(r,s);
    for(const side of [-1,1])for(const d of [0,r.width/2-.025]){
      const x=p.x-p.tz*d*side,z=p.z+p.tx*d*side;
      const key=chunkKey(Math.floor(x/CHUNK_SIZE),Math.floor(z/CHUNK_SIZE));
      if(!net.asphalt.get(key)?.some(e=>pointInConvex(e.polygon,x,z)))continue;
      assert.ok(officialCityTerrainHeight(x,z,index,net)<=officialRoadBase(x,z,net)-.10);
    }
  }
});
test('street-facing hillside closure follows curb grade and protects building access',async()=>{
  const {officialDrivingHeight}=await import('../src/official-roads.js');
  const parts=index.closures.filter(p=>p.solid&&p.streetFrontage);
  assert.ok(parts.length>200);
  assert.ok(parts.some(p=>p.h>3));
  assert.ok(parts.some(p=>p.roadId==='road-46'));
  assert.ok(parts.some(p=>p.roadId==='road-43'));
  let connected=0;
  for(const p of parts){
    const r=net.roads.find(r=>r.id===p.roadId),q=pointAtRoad(r,p.station),d=p.side*(r.width/2+r.sidewalk-.20);
    const walk=officialDrivingHeight(q.x-q.tz*d,q.z+q.tx*d,net);
    assert.ok(p.base+p.h>=walk+1.74);
    assert.ok(p.base<walk);
    const solid=index.collisionChunks.get(chunkKey(Math.floor(p.x/CHUNK_SIZE),Math.floor(p.z/CHUNK_SIZE))).find(v=>v.streetFrontage&&v.x===p.x&&v.z===p.z);
    assert.ok(solid&&!intersectsRoad(solid.polygon,net));
    assert.ok(parts.every(v=>v===p||v.roadId!==p.roadId||v.side!==p.side||v.station!==p.station));
    if(parts.some(v=>v.roadId===p.roadId&&v.side===p.side&&v.station>p.station&&v.station-p.station<.86&&Math.hypot(v.x-p.x,v.z-p.z)<1.1))connected++;
  }
  assert.ok(connected>100,'continuous adjacent sections: '+connected);
  assert.ok(lots.filter(l=>l.model.compactInfill).length>=4);
  assert.ok(index.miranteTrees.some(t=>t.roadId&&t.species==='amoreira'),'upper street tree pockets');
});

test('Luz and Jardim use curb-first parcels, true corner facades and accessible entrances',()=>{
  const luz=net.roads.find(r=>r.id==='road-3'),fronts=lots.filter(l=>l.model.avenueFrontage&&l.roadId===luz.id);
  assert.ok(fronts.length>=50);
  assert.ok(new Set(fronts.map(l=>l.model.floors)).size>=3);
  assert.ok(fronts.some(l=>l.model.streetShop));
  const fitted=lots.filter(l=>l.model.urbanFrontage);
  assert.ok(fitted.filter(l=>l.roadId.startsWith('phase2-jardim-')).length>200);
  assert.ok(fitted.filter(l=>l.polygon.length!==4).length>60);
  for(const l of fitted){
    assert.ok(!intersectsRoad(l.polygon,net),l.id);
    assert.equal(index.accessFor(l).length,1,l.id);
    const door=l.model.entrances[0],[a,b]=l.model.frontSpan;
    assert.ok(door.x-door.width/2>=a&&door.x+door.width/2<=b);
    assert.ok(l.collisionParts.some(p=>p.polygon.length===l.polygon.length));
    if(l.model.cornerFaces){
      const parts=[];residentialFacade(l.model,(...args)=>parts.push(args));
      for(const face of l.model.cornerFaces)assert.ok(parts.some(p=>p[7]===1&&p[11]===face.yaw));
    }
  }
  for(const l of fronts){
    assert.equal(l.roadId,luz.id);assert.equal(l.side,1);
    const p=pointAtRoad(luz,l.s);
    assert.ok(Math.sin(l.yaw)*p.tz-Math.cos(l.yaw)*p.tx>.99);
  }
  const walls=index.closures.filter(p=>p.streetFrontage&&p.solid&&p.roadId.startsWith('phase2-jardim-'));
  assert.ok(walls.length>0);
  assert.ok(walls.every(p=>p.wallReason==='gap'&&p.behindDistance>4.2||p.wallReason==='drop'&&p.behindDelta>=1));
  assert.ok(walls.every(p=>!intersectsRoad(rectangle(p.x,p.z,p.yaw,p.w,p.d),net)));
});

test('Encosta do Mirante is connected, terrain-fit and has deliberate public spaces',async()=>{
  const roads=net.roads.filter(r=>r.encosta&&!r.pedestrian),homes=lots.filter(l=>l.roadId.startsWith('phase2-encosta-')&&l.model.residentialKind);
  assert.equal(roads.length,27);
  assert.ok(roads.reduce((n,r)=>n+r.length,0)>2600);
  assert.equal(roads.filter(r=>[r.a,r.b].some(id=>net.nodes[id].hill)).length,4);
  assert.equal(net.trafficJunctions.filter(j=>net.nodes[j.nodeId].phase2District==='encosta-mirante').length,1);
  const {isOfficialLand}=await import('../src/official-map.js');
  const {isOfficialPaved}=await import('../src/official-roads.js');
  for(const r of roads){
    assert.ok(r.samples.every(p=>isOfficialPaved(p.x,p.z,net)&&isOfficialLand(p.x,p.z)),r.id);
    assert.equal(r.samples[0].y,net.nodes[r.a].y);
    assert.equal(r.samples.at(-1).y,net.nodes[r.b].y);
    for(let i=1;i<r.samples.length;i++)assert.ok(Math.abs(r.samples[i].y-r.samples[i-1].y)/(r.samples[i].s-r.samples[i-1].s)<.14);
  }
  const graph=buildTrafficGraph(net);
  assert.ok(graph.lanes.every(l=>l.next.length));
  assert.ok(homes.length>600&&homes.filter(l=>l.model.irregular).length>580);
  assert.ok(homes.filter(l=>l.model.lowerStorey).length>=50);
  assert.ok(homes.some(l=>l.model.streetShop));
  for(const l of homes){
    assert.ok(!intersectsRoad(l.polygon,net),l.id);
    assert.equal(index.accessFor(l).length,1,l.id);
  }
  const sites=lots.filter(l=>l.model.id.startsWith('encosta-'));
  assert.equal(sites.length,3);
  assert.ok(sites.some(l=>l.model.landmark==='square'&&l.model.name==='Praça das Amoreiras'));
  assert.ok(sites.every(l=>!intersectsRoad(l.polygon,net)&&index.accessFor(l).length===1));
  const ways=net.pedestrianWays.filter(r=>r.encosta);
  assert.equal(ways.length,2);
  for(const r of ways){
    assert.ok(r.samples.every(p=>isOfficialPaved(p.x,p.z,net)));
    assert.ok(!graph.lanes.some(l=>l.road.id===r.id));
    assert.ok(homes.some(l=>l.roadId===r.id&&l.side===1)&&homes.some(l=>l.roadId===r.id&&l.side===-1));
  }
  const walls=index.closures.filter(p=>p.solid&&p.streetFrontage&&p.roadId.startsWith('phase2-encosta-'));
  assert.ok(walls.length>0);
  assert.ok(walls.every(p=>p.wallReason==='gap'&&p.behindDistance>4.2||p.wallReason==='drop'&&p.behindDelta>=1));
  assert.ok(walls.every(p=>!intersectsRoad(rectangle(p.x,p.z,p.yaw,p.w,p.d),net)));
  const spawn=getRoadMapSpawn('acesso-encosta-mirante',net);
  assert.ok(isOfficialPaved(spawn.x,spawn.z,net)&&!collidesWithCity(index,spawn.x,spawn.z,spawn.yaw));
});

// Every built road and pedestrian way is checked along both edges, not
// merely the photo locations. The rendered soil must remain under the
// sidewalk plane even across junctions, curves, garage cuts and slopes.
test('all built streets have pavement clear of the terrain lattice',async()=>{
  const {sidewalkBase,PAVEMENT_LIFT}=await import('../src/official-roads.js');
  attachWalks(net,index,(x,z)=>officialCityTerrainHeight(x,z,index,net),(x,z)=>officialCityElevation(x,z,index,net));
  let samples=0,roads=0;
  for(const r of net.roads){
    let checked=0;
    const count=Math.max(2,Math.ceil(r.length/8));
    for(let j=0;j<count;j++){
      const p=pointAtRoad(r,r.length*(j+.5)/count);
      for(const side of [-1,1])for(const fraction of [.2,.6,.92]){
        const d=side*(r.pedestrian?r.width*.45*fraction:r.width/2+r.sidewalk*fraction);
        const x=p.x-p.tz*d,z=p.z+p.tx*d,k=chunkKey(Math.floor(x/CHUNK_SIZE),Math.floor(z/CHUNK_SIZE));
        if(!net.sidewalk.get(k)?.some(e=>pointInConvex(e.polygon,x,z))||net.asphalt.get(k)?.some(e=>pointInConvex(e.polygon,x,z)))continue;
        const top=sidewalkBase(x,z,net)+PAVEMENT_LIFT;
        const y=officialCityTerrainHeight(x,z,index,net);
        assert.ok(Number.isFinite(y)&&y<=top+.005,r.name+' '+p.s.toFixed(1)+' soil '+(y-top).toFixed(3));
        checked++;samples++;
      }
    }
    if(checked)roads++;
  }
  console.log('Auditoria de passeios:',roads,'vias,',samples,'amostras');
  assert.ok(roads>=net.roads.length*.95&&samples>1000);
  assert.ok(!lots.some(l=>l.id==='official-lot-encaixe-mirante-viela-sol--1-0'));
  const upper=lots.filter(l=>l.model.rearUpper);
  assert.ok(upper.length>=1);
  assert.ok(upper.every(l=>l.model.floors>=2&&index.accessFor(l).some(a=>a.door.upper)));
});
