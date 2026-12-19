import test from 'node:test';
import assert from 'node:assert/strict';
import {LOT_PARTS} from '../src/official-lots-data.js';
import {decodeOfficialLots,createOfficialCityIndex,officialCityTerrainHeight} from '../src/official-city-layout.js';
import {getOfficialNetwork} from '../src/official-roads.js';
import {landscapeChunk} from '../src/official-landscape.js';
import {urbanZoneAt,ZONES} from '../src/official-urban.js';
import {isOfficialLand,coastDistance} from '../src/official-map.js';
import {chunkAt} from '../src/chunks.js';
const network=getOfficialNetwork(),lots=decodeOfficialLots(LOT_PARTS.join(''),network),index=createOfficialCityIndex(lots,network);
const heightAt=(x,z)=>officialCityTerrainHeight(x,z,index,network);
import {entranceStrip} from '../src/walk-network.js';
test('only real door connections produce automatic paths, including rear doors',()=>{
  let checked=0;
  for(let i=0;i<lots.length;i+=89){
    const lot=lots[i];
    for(const link of index.accessFor(lot)){
      assert.ok(['street','alley'].includes(link.destination));
      assert.ok(lot.model.entrances.includes(link.door));
      const strip=entranceStrip(link);
      assert.ok(strip&&strip.polygon.length===4);
      assert.ok(strip.length<=15);
      checked++;
    }
  }
  assert.ok(checked>100);
  assert.equal(entranceStrip({sections:[]}),null);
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
      {assert.notEqual(item.model.id,'landscape/bench');trees.push(item);}
    }
  }
  assert.ok(trees.length>=80,trees.length);
  assert.ok(new Set(trees.map(t=>t.model.id)).size>=3);
  assert.ok(new Set(trees.map(t=>Math.floor(t.x/32)+','+Math.floor(t.z/32))).size>=20);
});

import {attachWalks} from '../src/walk-network.js';
import {officialRoadChunk} from '../src/official-roads.js';
import {officialCityElevation} from '../src/official-city-layout.js';
test('Orla Sul hillside has supported surfaces and matching heights across neighbouring chunks',()=>{
  index.erasers=new Map();
  index.paving=new Map();
  attachWalks(network,index,heightAt,(x,z)=>officialCityElevation(x,z,index,network));
  const seen=new Map();
  let matched=0;
  for(let x=8;x<=10;x++)for(let z=44;z<=46;z++){
    const mesh=officialRoadChunk(x,z,network)?.sidewalk;
    if(!mesh)continue;
    const p=mesh.positions;
    for(let i=0;i<mesh.indices.length;i+=3){
      const [a,b,c]=mesh.indices.slice(i,i+3).map(j=>3*j);
      const area=(p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]);
      if(Math.abs(area)<1e-7)continue;
      for(const j of [a,b,c]){
        const [u,h,v]=p.slice(j,j+3),lift=h-heightAt(u,v);
        assert.ok(lift>=-.001&&lift<=.271,'unsupported pavement at '+u+','+v);
        if(u%32&&v%32)continue;
        const key=u+','+v,previous=seen.get(key);
        if(previous&&(previous.x!==x||previous.z!==z)){
          assert.ok(Math.abs(h-previous.h)<.001,key);
          matched++;
        }
        seen.set(key,{x,z,h});
      }
    }
  }
  assert.ok(matched>10);
});
