import test from 'node:test';
import assert from 'node:assert/strict';
import {getOfficialNetwork,pointAtRoad,officialDrivingHeight,BRIDGE_LEVEL,officialRoadChunk} from '../src/official-roads.js';
import {officialTerrainHeight} from '../src/official-map.js';
import {beachfrontLots,intersectsRoad,createOfficialCityIndex} from '../src/official-city-layout.js';
import {buildTrafficGraph} from '../src/npc-traffic.js';
import {chunkAt,chunkKey} from '../src/chunks.js';
import {pointInConvex,intersectConvex} from '../src/road-surface.js';
import {residentialModels,residentialFacade} from '../src/residential.js';
const n=getOfficialNetwork(),streets=n.roads.filter(r=>r.residentialStreet);
test('Rua das Enseadas corre atrás da Orla e liga Canal e Flores e termina na Luz',()=>{
  assert.equal(streets.length,2);
  assert.ok(streets.every(r=>r.kind==='local'&&r.width===7.2&&r.lanes===1));
  assert.ok(streets.reduce((sum,r)=>sum+r.length,0)>1350);
  assert.deepEqual(n.trafficJunctions.filter(j=>!n.nodes[j.nodeId].suburb).map(j=>j.roadId),['road-6','road-2','road-3']);
  assert.equal(streets.at(-1).b,n.trafficJunctions.filter(j=>!n.nodes[j.nodeId].suburb).at(-1).nodeId);
  assert.equal(n.nodes[streets.at(-1).b].roads.length,1);
  assert.equal(n.nodes[1].roads.length,1);
  let wet=0;
  for(const r of streets)for(const p of r.samples){
    const c=chunkAt(p.x,p.z),key=chunkKey(c.x,c.z);
    assert.ok(n.asphalt.get(key).some(e=>pointInConvex(e.polygon,p.x,p.z)));
    if(officialTerrainHeight(p.x,p.z)<0){wet++;assert.ok(officialDrivingHeight(p.x,p.z,n)>=BRIDGE_LEVEL);}
  }
  assert.ok(wet>0);
  assert.ok(n.humps.some(h=>streets.some(r=>r.id===h.roadId)));
  const p=pointAtRoad(streets[0],200),c=chunkAt(p.x,p.z),mesh=officialRoadChunk(c.x,c.z,n);
  assert.ok(mesh.asphalt.indices.length&&mesh.sidewalk.indices.length);
});
test('NPCs podem entrar, sair, atravessar e obedecer aos sinais dos novos cruzamentos',()=>{
  const g=buildTrafficGraph(n);
  for(const j of n.trafficJunctions.filter(j=>!n.nodes[j.nodeId].suburb)){
    const turns=g.turns.filter(t=>t.node===j.nodeId);
    assert.ok(turns.length>=8);
    assert.ok(g.lanes.some(l=>l.road.id===j.roadId&&l.signal?.group===j.nodeId+':main'));
    assert.ok(g.lanes.some(l=>l.road.residentialStreet&&l.signal?.group===j.nodeId+':local'));
  }
  assert.ok(g.lanes.every(l=>l.next.length));
});
test('bairro combina casas, sobrados e apartamentos sem atravessar calçadas ou outros lotes',()=>{
  const lots=beachfrontLots(n),res=lots.filter(l=>l.model.residentialKind),idx=createOfficialCityIndex(lots,n);
  assert.ok(res.length>=80);
  for(const kind of ['house','townhouse','apartment'])assert.ok(res.some(l=>l.model.residentialKind===kind));
  for(const l of res){
    assert.equal(intersectsRoad(l.lotPolygon,n),false);
    assert.ok(lots.every(q=>q===l||intersectConvex(l.lotPolygon,q.lotPolygon).length===0));
    assert.equal(idx.accessFor(l).length,1);
  }
  assert.ok(lots.some(l=>l.model.id==='shopping-enseada')&&lots.some(l=>l.model.id==='bar-da-esquina'));
  for(const m of residentialModels){
    const pieces=[];residentialFacade(m,(...args)=>pieces.push(args));
    assert.ok(pieces.length>10&&pieces.length<150);
    for(const [x,y,z,w,h,d] of pieces)assert.ok([x,y,z,w,h,d].every(Number.isFinite)&&w>0&&h>0&&d>0&&y+h/2<=m.height+.02);
  }
});

test('muros acompanham os fundos da Orla e deixam espaço para a fileira de casas',()=>{
  const lots=beachfrontLots(n),idx=createOfficialCityIndex(lots,n);
  const walls=[...idx.siteChunks.values()].flat().filter(o=>o.solid&&o.z===-33.25);
  assert.ok(walls.length>100);
  for(const r of streets.slice(0,2)){
    assert.equal(r.samples[0].z,-59);
    assert.ok(Math.abs(r.samples[0].z)-r.width/2-r.sidewalk-33.25-.15>=19.9);
  }
  for(const lot of lots.filter(l=>[0,1,5].includes(l.roadIndex)&&l.model.id.startsWith('orla-'))){
    assert.ok(lot.bounds.minZ+33.1>=3);
    assert.ok(walls.some(w=>Math.abs(w.x-lot.x)<=w.w/2+1),lot.id);
  }
  const solids=new Set([...idx.collisionChunks.values()].flat().filter(o=>o.z===-33.25));
  for(const w of solids){
    assert.ok(!intersectsRoad(w.polygon,n));
    assert.ok(lots.every(l=>!intersectConvex(w.polygon,l.polygon).length));
  }
});

test('cada semáforo mostra as lentes ao motorista que se aproxima pela faixa correta',()=>{
  const graph=buildTrafficGraph(n);
  const indexed=[...n.signalIndex.values()].flat();
  for(const a of n.approaches.filter(a=>a.signal)){
    const lanes=graph.lanes.filter(l=>l.road.id===a.road.id&&(a.dir==null||l.dir===a.dir)&&
      (l.dir===1?l.road.b:l.road.a)===a.nodeId&&l.signal?.group===a.groupId);
    assert.ok(lanes.length,a.id);
    const lane=lanes[0],p=pointAtRoad(a.road,lane.endS);
    const {x,z,ox,oz}=a.signal;
    assert.ok((ox*p.tx+oz*p.tz)*lane.dir<-.95,a.id+' está de costas');
    assert.ok((-(x-p.x)*p.tz+(z-p.z)*p.tx)*lane.dir>0,a.id+' lado incorreto');
    assert.ok(indexed.some(s=>s.x===x&&s.z===z&&s.ox===ox&&s.oz===oz&&s.groupId===a.groupId),a.id);
  }
  for(const c of n.midblockCrossings.filter(c=>c.control==='signal')){
    for(const a of c.approaches){
      const p=pointAtRoad(c.road,a.stopS),{ox,oz}=a.signal;
      assert.ok((ox*p.tx+oz*p.tz)*a.dir<-.95,c.id);
    }
  }
});

test('encontros em T mantêm a borda da avenida reta e a ponta da Orla não tem bolota',()=>{
  const paved=(x,z)=>{
    const c=chunkAt(x,z);
    return (n.asphalt.get(chunkKey(c.x,c.z))??[]).some(e=>pointInConvex(e.polygon,x,z));
  };
  for(const j of n.trafficJunctions){
    const node=n.nodes[j.nodeId],road=node.residentialJunction.road;
    if(node.roads.length!==1)continue;
    const local=node.roads[0],p=pointAtRoad(road,j.s);
    const q=pointAtRoad(local,local.a===node.id?8:local.length-8);
    const side=Math.sign(-(q.x-p.x)*p.tz+(q.z-p.z)*p.tx);
    for(const d of [-4,0,4]){
      const r=pointAtRoad(road,j.s+d),offset=-side*(road.width/2+.7);
      assert.equal(paved(r.x-r.tz*offset,r.z+r.tx*offset),false,'node '+node.id);
    }
  }
  const end=n.nodes[1],road=end.roads[0],p=pointAtRoad(road,road.length);
  for(const f of [-5,0,2]){
    assert.ok(paved(p.x+p.tx*f,p.z+p.tz*f));
    for(const side of [-1,1]){
      const offset=side*(road.width/2+.7);
      assert.equal(paved(p.x+p.tx*f-p.tz*offset,p.z+p.tz*f+p.tx*offset),false);
    }
  }
  assert.equal(paved(p.x+p.tx*4,p.z+p.tz*4),false);
});

test('casas dos dois lados da paralela, com quintal entre as residências e o muro',()=>{
  const lots=beachfrontLots(n),idx=createOfficialCityIndex(lots,n);
  for(const road of streets){
    const homes=lots.filter(l=>l.roadId===road.id&&l.model.residentialKind);
    for(const side of [-1,1]){
      const row=homes.filter(l=>l.side===side);
      assert.ok(row.length>=Math.floor(road.length/24),road.id+' lado '+side);
      for(const l of row)assert.equal(idx.accessFor(l).length,1,l.id);
    }
    for(const l of homes.filter(l=>l.side===1)){
      assert.notEqual(l.model.residentialKind,'apartment');
      // Back wall stays at least three metres behind the house.
      assert.ok(l.bounds.maxZ<=-36.4,l.id);
      // On the straight portion, the entrance faces the local road and
      // the rear of the house is between the road and the wall.
      if(l.x<450){
        assert.ok(l.bounds.minZ>-59+road.width/2+road.sidewalk);
        assert.ok(l.bounds.maxZ>-42);
        assert.ok(Math.cos(l.yaw)<-.95,l.id);
      }
    }
  }
});
