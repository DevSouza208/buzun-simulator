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

test('Praça da Luz conserva faixas transversais em todas as avenidas, sem travessias em X',()=>{
  const plaza=network.nodes[3];
  const paint=[...new Set([...network.paint.values()].flat())];
  assert.ok(!paint.some(e=>e.roadId==='scramble'));
  for(const road of plaza.roads){
    assert.ok(paint.filter(e=>e.roadId===road.id&&e.polygon.some(p=>Math.hypot(p.x-plaza.x,p.z-plaza.z)<82)).length>10);
  }
  const cuts=[...new Set([...network.crossings.values()].flat())];
  assert.ok(!cuts.some(c=>c.half===4.1&&Math.hypot(c.x-plaza.x,c.z-plaza.z)<70));
  assert.ok(!network.plans.find(p=>p.id===plaza.id));
  assert.equal([...network.stopIndex.values()].flat().filter(s=>s.kind==='yield'&&Math.hypot(s.x-plaza.x,s.z-plaza.z)<82).length,5);
});


test('Catedral da Luz tem terreno próprio, sem sobrepor a via ou lotes vizinhos',async()=>{
  const {cathedral,cathedralFacade}=await import('../src/cathedral.js');
  const {intersectsRoad}=await import('../src/official-city-layout.js');
  const {intersectConvex}=await import('../src/road-surface.js');
  const {localToWorld}=await import('../src/city-access.js');
  const {collidesWithCity}=await import('../src/city-layout.js');
  const lots=beachfrontLots(network),lot=lots.find(l=>l.model.id===cathedral.id);
  assert.ok(lot&&lot.roadIndex===3&&lot.s>350&&lot.s<500);
  assert.equal(intersectsRoad(lot.polygon,network),false);
  assert.ok(lots.filter(l=>l!==lot).every(l=>!intersectConvex(l.polygon,lot.polygon).length));
  assert.ok(collidesWithCity(index,lot.x,lot.z,0));
  const plaza=localToWorld(lot,0,37),spawn=getRoadMapSpawn('catedral',network);
  assert.equal(collidesWithCity(index,plaza.x,plaza.z,0),false);
  assert.equal(collidesWithCity(index,spawn.x,spawn.z,spawn.yaw),false);
  assert.ok(Math.abs(terrain(plaza.x,plaza.z)-lot.pad)<.15);
  let top=0,parts=0;const shapes=new Set();
  cathedralFacade((x,y,z,w,h,d,color,finish,pitch,shape,roll,yaw)=>{
    assert.ok([x,y,z,w,h,d,color,finish,pitch,roll,yaw].every(Number.isFinite));
    assert.ok(Math.min(w,h,d)>0);
    top=Math.max(top,y+h/2);parts++;shapes.add(shape);
  });
  assert.equal(top,66);assert.ok(parts<300);
  assert.ok(shapes.has('gable')&&shapes.has('spire')&&shapes.has('round'));
});

test('Canal e Ipês integram a malha, com quatro pontes e canal aberto sob o tabuleiro',async()=>{
  const {canalX,canalDistance}=await import('../src/canal-avenues.js');
  const {officialElevation}=await import('../src/official-map.js');
  const {roadTerrainHeight,officialDrivingHeight,isRoadMapPassable}=await import('../src/official-roads.js');
  assert.ok(canalX(-930)-canalX(0)>250);
  for(const z of [0,-59,-440,-930]){
    const x=canalX(z);
    assert.ok(officialElevation(x,z)<0);
    assert.ok(roadTerrainHeight(x,z,network)<0);
    assert.ok(officialDrivingHeight(x,z,network)>3);
    assert.ok(isRoadMapPassable(x,z,network));
    const c=chunkAt(x,z),geometry=buildOfficialRoadChunk(prepareOfficialRoadChunk(c.x,c.z,network));
    assert.ok(geometry.asphalt.indices.length&&geometry.bridges.length);
    assert.ok(geometry.asphalt.positions.every(Number.isFinite));
  }
  assert.equal(isRoadMapPassable(canalX(-200),-200,network),false);
  assert.equal(network.nodes[3].roads.filter(r=>r.name==='Avenida dos Ipês').length,2);
  assert.equal(network.nodes[6].roads.length,3);
  assert.equal(network.nodes[7].roads.length,3);
  for(const r of network.roads.filter(r=>r.name==='Avenida do Canal')){
    assert.ok(r.samples.every(p=>canalDistance(p.x,p.z)>15));
  }
  const bridges=new Set([...network.bridgeIndex.values()].flat().map(b=>b.road.id));
  assert.deepEqual([...bridges].sort(),['road-0','road-11','road-13','road-9']);
  for(const id of ['canal','ipes']){
    const pose=getRoadMapSpawn(id,network);
    assert.ok(isRoadMapPassable(pose.x,pose.z,network));
    assert.ok(Math.abs(pose.x)>100);
  }
  assert.ok(beachfrontLots(network).every(l=>l.lotPolygon.every(p=>canalDistance(p.x,p.z)>0)));
});

test('Orla e Luz: curvas tangentes nos dois cantos e calçadão contínuo',async()=>{
  const {pointInConvex}=await import('../src/road-surface.js');
  const {pointAtRoad}=await import('../src/official-roads.js');
  const node=network.nodes[4];
  const covered=(index,x,z)=>{const c=chunkAt(x,z);return (index.get(chunkKey(c.x,c.z))??[]).some(e=>pointInConvex(e.polygon,x,z));};
  const fans=[...new Set([...network.asphalt.values()].flat())].filter(e=>e.roadId==='node-4');
  assert.ok(fans.some(e=>e.polygon.every(p=>p.x<node.x)));
  assert.ok(fans.some(e=>e.polygon.some(p=>p.x>node.x)));
  for(let x=node.x-44;x<=node.x+30;x+=.5){
    assert.ok(covered(network.asphalt,x,6.7));
    assert.equal(covered(network.asphalt,x,7),false);
    assert.ok(covered(network.sidewalk,x,12));
  }
  for(const entry of fans){
    const c=entry.polygon.reduce((sum,p)=>({x:sum.x+p.x/3,z:sum.z+p.z/3}),{x:0,z:0});
    assert.ok(covered(network.sidewalk,c.x,c.z));
  }
  const approaches=network.approaches.filter(a=>a.nodeId===node.id);
  assert.equal(approaches.length,3);
  assert.ok(approaches.every(a=>a.signal));
  for(const a of approaches){
    const r=a.road,p=pointAtRoad(r,r.a===node.id?r.markStart:r.markEnd);
    assert.ok(Math.hypot(p.x-node.x,p.z-node.z)>15);
  }
  for(const x of [655,685,705])for(const z of [-10,5]){
    const c=chunkAt(x,z),g=buildOfficialRoadChunk(prepareOfficialRoadChunk(c.x,c.z,network));
    assert.ok(g.asphalt.indices.length&&g.sidewalk.indices.length);
    assert.ok(g.asphalt.positions.every(Number.isFinite)&&g.sidewalk.positions.every(Number.isFinite));
  }
});

test('Praça da Luz: três faixas circulares, canteiro, sinalização e prédios luminosos',async()=>{
  const {officialDrivingHeight}=await import('../src/official-roads.js');
  const {pointInConvex}=await import('../src/road-surface.js');
  const {collidesWithCity}=await import('../src/city-layout.js');
  const {LUZ_ROUNDABOUT,plazaPoint,plazaRadius}=await import('../src/plaza-roundabout.js');
  const {buildTrafficGraph}=await import('../src/npc-traffic.js');
  const asphalt=(x,z)=>{const c=chunkAt(x,z);return (network.asphalt.get(chunkKey(c.x,c.z))??[]).some(e=>pointInConvex(e.polygon,x,z));};
  assert.equal(network.roads.filter(r=>r.oneWay&&r.id!=='phase2-jardim-32').length,0);
  assert.equal(network.nodes[3].roads.length,5);
  assert.equal(network.roundabout.lanes,3);
  assert.ok(!asphalt(LUZ_ROUNDABOUT.x,LUZ_ROUNDABOUT.z));
  const chunks=new Set();
  for(let i=0;i<72;i++)for(const r of [26,30,34]){
    const angle=i*Math.PI/36,p=plazaPoint(angle,r),yaw=angle;
    assert.ok(asphalt(p.x,p.z));
    assert.ok(Number.isFinite(officialDrivingHeight(p.x,p.z,network)));
    assert.equal(collidesWithCity(index,p.x,p.z,yaw),false);
    const c=chunkAt(p.x,p.z);chunks.add(chunkKey(c.x,c.z));
  }
  for(const path of buildTrafficGraph(network).turns.filter(p=>p.roundabout))
    for(const p of path.points)assert.equal(collidesWithCity(index,p.x,p.z,Math.atan2(p.tx,-p.tz)),false);
  for(const key of chunks){
    const [x,z]=key.split(',').map(Number),g=buildOfficialRoadChunk(prepareOfficialRoadChunk(x,z,network));
    assert.ok(g.asphalt.indices.length);
    for(const k of ['asphalt','sidewalk','white','yellow'])assert.ok(g[k].positions.every(Number.isFinite));
  }
  const towers=beachfrontLots(network).filter(l=>l.plazaLighting);
  assert.ok(towers.length>=20);
  for(const r of network.nodes[3].roads)
    assert.ok(towers.some(l=>l.roadId===r.id&&plazaRadius(l.x,l.z)<160));
});

test('catálogo usa IDs estáveis mesmo se o navegador carregar duas versões do módulo',async()=>{
  const {frontages}=await import('../src/orla.js?v=cache-antigo');
  const {ORLA_CATALOG}=await import('../src/orla-catalog.js');
  const records=frontages();
  assert.ok(records.some(r=>!ORLA_CATALOG.includes(r.model)));
  const recovered=beachfrontLots(network,records);
  const normal=beachfrontLots(network);
  assert.equal(recovered.length,normal.length);
  assert.deepEqual(recovered.map(l=>[l.id,l.model.id,l.modelIndex]),normal.map(l=>[l.id,l.model.id,l.modelIndex]));
  assert.ok(recovered.every(l=>l.modelIndex>=0&&Number.isFinite(l.width)&&Number.isFinite(l.depth)));
});

test('retornos têm sinalização, espaço sem canteiro e carro inteiro livre de colisões',async()=>{
  const {buildTrafficGraph,lanePose}=await import('../src/npc-traffic.js');
  const {collidesWithCity}=await import('../src/city-layout.js');
  const {gardens,breaks}=await import('../src/boulevard.js');
  const {canDriveRoadMap}=await import('../src/official-roads.js');
  const g=buildTrafficGraph(network);
  const vehicle={width:1.78,length:3.8};
  const painted=[...new Set([...network.paint.values()].flat())];
  for(const r of network.medianTurnarounds){
    assert.ok(gardens.every(([a,b])=>b<=r.s-r.half||a>=r.s+r.half));
    assert.ok(breaks.every(s=>Math.abs(s-r.s)>r.half+5));
  }
  for(const t of g.turns.filter(t=>t.uturn)){
    const to=t.next[0].to;
    assert.ok(painted.some(e=>e.roadId==='turnaround:'+to.road.id));
    for(let s=0;s<=t.length;s+=.35){
      const p=lanePose(t,s);
      assert.equal(collidesWithCity(index,p.x,p.z,p.yaw,vehicle),false,t.id);
      assert.ok(canDriveRoadMap(p,vehicle,network),t.id);
    }
    const p=lanePose(t,t.length/2),c=chunkAt(p.x,p.z),mesh=buildOfficialRoadChunk(prepareOfficialRoadChunk(c.x,c.z,network));
    assert.ok(mesh.asphalt.indices.length&&mesh.asphalt.positions.every(Number.isFinite));
  }
});


test('roundabout arms retain constant road width and all five exits per incoming lane',async()=>{
  const {pointAtRoad}=await import('../src/official-roads.js');
  const {pointInConvex}=await import('../src/road-surface.js');
  const {buildTrafficGraph}=await import('../src/npc-traffic.js');
  for(const r of network.nodes[3].roads)for(const d of [42,48,55,61]){
    const p=pointAtRoad(r,r.a===3?d:r.length-d);
    for(const side of [-1,1]){
      const at=offset=>({x:p.x-p.tz*offset*side,z:p.z+p.tx*offset*side});
      const covered=q=>{const c=chunkAt(q.x,q.z);return (network.asphalt.get(chunkKey(c.x,c.z))??[]).some(e=>e.roadId===r.id&&pointInConvex(e.polygon,q.x,q.z));};
      assert.ok(covered(at(r.width/2-.15)));
      assert.ok(!covered(at(r.width/2+.15)));
    }
  }
  const graph=buildTrafficGraph(network),lanes=graph.lanes.filter(l=>l.next.some(n=>n.to.roundabout));
  assert.equal(lanes.length,12);
  assert.ok(lanes.every(l=>l.next.filter(n=>n.to.roundabout).length===5));
});
test('wheel pivot rolls forward around negative X and reverses when backing up',async()=>{
  const {wheelRollAngle}=await import('../src/vehicle-ground.js');
  assert.equal(wheelRollAngle(0,.32,.32),-1);
  assert.equal(wheelRollAngle(0,-.32,.32),1);
  assert.equal(wheelRollAngle(-1,-.32,.32),0);
});
