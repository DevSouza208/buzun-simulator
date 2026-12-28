import test from 'node:test';
import assert from 'node:assert/strict';
import {getOfficialNetwork,pointAtRoad,prepareOfficialRoadChunk,buildOfficialRoadChunk} from '../src/official-roads.js';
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
  assert.equal([...n.stopIndex.values()].flat().length,1);
});
