import test from 'node:test';
import assert from 'node:assert/strict';
import {getOfficialNetwork,pointAtRoad,prepareOfficialRoadChunk,buildOfficialRoadChunk,ROAD_SIGN,roadSignPose,TRAFFIC_LIMITS} from '../src/official-roads.js';
import {chunkAt,chunkKey} from '../src/chunks.js';
import {pointInConvex} from '../src/road-surface.js';
const n=getOfficialNetwork();
test('cada lombada tem aviso antes da rampa, à direita dos sentidos permitidos e fora da pista',()=>{
  const signs=[...n.humpSignIndex.values()].flat();
  assert.equal(signs.length,n.humps.reduce((sum,h)=>sum+(n.roads.find(r=>r.id===h.roadId).oneWay?1:2),0));
  for(const h of n.humps){
    const road=n.roads.find(r=>r.id===h.roadId);
    const matching=signs.filter(s=>s.roadId===h.roadId&&s.humpS===h.s);
    assert.deepEqual(matching.map(s=>s.dir).sort(),road.oneWay?[1]:[-1,1]);
    for(const s of matching){
      const advance=(h.s-s.s)*s.dir;
      assert.ok(advance>=5&&advance<=24);
      const p=pointAtRoad(road,s.s);
      assert.ok((s.x-p.x)*(-p.tz*s.dir)+(s.z-p.z)*(p.tx*s.dir)>road.width/2);
      assert.ok(s.tx*p.tx*s.dir+s.tz*p.tz*s.dir>.99);
      const c=chunkAt(s.x,s.z),key=chunkKey(c.x,c.z);
      assert.ok(!n.asphalt.get(key)?.some(e=>pointInConvex(e.polygon,s.x,s.z)));
      assert.ok(n.sidewalk.get(key)?.some(e=>pointInConvex(e.polygon,s.x,s.z)));
      assert.equal(signs.filter(x=>x===s).length,1);
      const chunk=buildOfficialRoadChunk(prepareOfficialRoadChunk(c.x,c.z,n));
      assert.ok(chunk.humpSigns.some(q=>q.roadId===s.roadId&&q.s===s.s&&q.dir===s.dir));
    }
  }
  assert.equal([...n.stopIndex.values()].flat().filter(s=>s.kind!=='yield').length,0);
  assert.equal([...n.stopIndex.values()].flat().filter(s=>s.kind==='yield').length,5);
});

test('placas de velocidade correspondem aos limites dos NPCs e chegam ao chunk correto',()=>{
  const signs=[...n.speedSignIndex.values()].flat(),other=[...n.signalIndex.values(),...n.lampIndex.values(),...n.stopIndex.values(),...n.humpSignIndex.values()].flat();
  assert.ok(signs.length>=90);
  for(const road of n.roads)for(const dir of road.oneWay?[1]:[1,-1]){
    assert.ok(signs.some(p=>p.roadId===road.id&&p.dir===dir),road.id+' '+dir);
  }
  for(const s of signs){
    const road=n.roads.find(r=>r.id===s.roadId),p=pointAtRoad(road,s.s);
    assert.equal(s.limit,TRAFFIC_LIMITS[road.kind]);
    assert.ok((s.x-p.x)*(-p.tz*s.dir)+(s.z-p.z)*(p.tx*s.dir)>road.width/2);
    assert.ok(s.tx*p.tx*s.dir+s.tz*p.tz*s.dir>.99);
    const c=chunkAt(s.x,s.z),key=chunkKey(c.x,c.z);
    assert.ok(!n.asphalt.get(key)?.some(e=>pointInConvex(e.polygon,s.x,s.z)));
    assert.ok(n.sidewalk.get(key)?.some(e=>pointInConvex(e.polygon,s.x,s.z)));
    assert.ok([...other,...signs.filter(p=>p!==s)].every(q=>Math.hypot(q.x-s.x,q.z-s.z)>3.5));
  }
  for(const [key,expected] of n.speedSignIndex){
    const [cx,cz]=key.split(',').map(Number);
    const chunk=buildOfficialRoadChunk(prepareOfficialRoadChunk(cx,cz,n));
    assert.deepEqual(chunk.speedSigns,expected);
  }
});
test('a chapa e a face de todas as placas ficam na frente do poste sem interseção',()=>{
  const all=[...n.stopIndex.values(),...n.humpSignIndex.values(),...n.speedSignIndex.values()].flat();
  const {poleDiameter,backThickness}=ROAD_SIGN;
  for(const s of all){
    const {pole,back,face,yaw}=roadSignPose(s,3);
    const front=([x,,z])=>-(x-pole[0])*s.tx-(z-pole[2])*s.tz;
    assert.ok(front(back)-backThickness/2>poleDiameter/2);
    assert.ok(front(face)>front(back)+backThickness/2);
    assert.ok(Math.sin(yaw)*s.tx+Math.cos(yaw)*s.tz<-.99);
    assert.ok(face[1]===back[1]&&face[1]>pole[1]);
  }
});
