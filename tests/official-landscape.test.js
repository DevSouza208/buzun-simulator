import test from 'node:test';
import assert from 'node:assert/strict';
import {LOT_PARTS} from '../src/official-lots-data.js';
import {decodeOfficialLots,createOfficialCityIndex,officialCityTerrainHeight,intersectsRoad} from '../src/official-city-layout.js';
import {getOfficialNetwork} from '../src/official-roads.js';
import {rearWalkways,landscapeChunk} from '../src/official-landscape.js';
import {urbanZoneAt,ZONES} from '../src/official-urban.js';
import {isOfficialLand,coastDistance} from '../src/official-map.js';
import {chunkAt} from '../src/chunks.js';
const network=getOfficialNetwork(),lots=decodeOfficialLots(LOT_PARTS.join(''),network),index=createOfficialCityIndex(lots,network);
const heightAt=(x,z)=>officialCityTerrainHeight(x,z,index,network);
test('rear paving follows terrain, avoids asphalt and is present around houses',()=>{
  let checked=0,withPath=0;
  for(let i=0;i<lots.length;i+=89){
    const lot=lots[i];if(lot.model.category!=='residential')continue;checked++;
    const paths=rearWalkways(lot,index,network,heightAt);if(paths.length)withPath++;
    for(const path of paths){assert.ok(!intersectsRoad(path.polygons[0],network));
      for(const t of path.triangles)for(const p of t)assert.ok(Math.abs(p.y-heightAt(p.x,p.z)-.035)<1e-8);}
  }
  assert.ok(withPath/checked>.85,withPath+'/'+checked);
});
test('vegetation is deterministic across chunk reloads and remains on dry land',()=>{
  let count=0;
  for(let i=0;i<lots.length;i+=177){
    const c=chunkAt(lots[i].x,lots[i].z),a=landscapeChunk(c.x,c.z,index,network,heightAt);
    assert.deepEqual(a,landscapeChunk(c.x,c.z,index,network,heightAt));
    for(const p of a){count++;assert.ok(isOfficialLand(p.x,p.z)&&coastDistance(p.x,p.z)>2);
      assert.ok(![ZONES.water,ZONES.beach,ZONES.external].includes(urbanZoneAt(p.x,p.z)));assert.equal(p.y,heightAt(p.x,p.z));}
  }
  assert.ok(count>70,count);
});
test('south waterfront neighborhood has varied trees across the hillside',()=>{
  const trees=[];
  for(let x=4;x<=10;x++)for(let z=42;z<=47;z++){
    for(const item of landscapeChunk(x,z,index,network,heightAt)){
      if(item.model.id!=='landscape/bench')trees.push(item);
    }
  }
  assert.ok(trees.length>=80,trees.length);
  assert.ok(new Set(trees.map(t=>t.model.id)).size>=3);
  assert.ok(new Set(trees.map(t=>Math.floor(t.x/32)+','+Math.floor(t.z/32))).size>=20);
});
