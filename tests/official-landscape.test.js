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

import {attachWalks,walkContacts} from '../src/walk-network.js';
import {officialRoadChunk,pointAtRoad} from '../src/official-roads.js';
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

test('south neighbourhood pedestrian approaches have continuous support across their width',()=>{
  const chunks=new Map();
  function floor(x,z){
    const c=chunkAt(x,z),key=c.x+','+c.z;
    if(!chunks.has(key)){
      const data=officialRoadChunk(c.x,c.z,network);
      chunks.set(key,walkContacts(data.sidewalk));
    }
    return chunks.get(key)(x,z);
  }
  const local=createOfficialCityIndex(lots,network);
  local.paving=new Map();
  attachWalks(network,local,(x,z)=>officialCityTerrainHeight(x,z,local,network),
    (x,z)=>officialCityElevation(x,z,local,network));
  let sections=0,tilted=0;
  for(const r of network.roads){
    if(!r.samples.some(p=>p.x>96&&p.x<416&&p.z>1312&&p.z<1568))continue;
    for(let i=1;i<r.length;i+=.5){
      const p=pointAtRoad(r,i);
      if(p.x<96||p.x>416||p.z<1312||p.z>1568)continue;
      for(const sign of [-1,1]){
        const at=f=>{const d=sign*(r.width/2+r.sidewalk*f);return floor(p.x-p.tz*d,p.z+p.tx*d)};
        const diff=Math.abs(at(.15)-at(.85));
        if(!Number.isFinite(diff))continue;
        sections++;
        if(diff>.03)tilted++;
        assert.ok(diff<.30,r.id+' corner at '+i);
      }
    }
  }
  assert.ok(sections>=7100&&tilted/sections<.06);
  let count=0,acrossCount=0,uneven=0;
  for(const lot of lots){
    if(lot.x<96||lot.x>416||lot.z<1312||lot.z>1568)continue;
    for(const link of local.accessFor(lot)){
      const start=link.sections[0],end=link.sections.at(-1),steps=Math.ceil(link.run*10);
      const left=[];
      for(const f of [.15,.5,.85]){
        const across=(pair,k)=>(1-f)*pair[0][k]+f*pair[1][k];
        let previous;
        for(let i=0;i<=steps;i++){
          const t=i/steps;
          const at=k=>(1-t)*across(start,k)+t*across(end,k);
          const h=floor(at('x'),at('z'));
          assert.ok(Number.isFinite(h),lot.id+' missing walk');
          if(i)assert.ok(Math.abs(h-previous)<.10,lot.id+' abrupt step');
          if(f===.15)left[i]=h;
          if(f===.85){
            acrossCount++;
            const delta=Math.abs(h-left[i]);
            assert.ok(delta<.09,lot.id+' tilted entrance');
            if(delta>.03)uneven++;
          }
          previous=h;
        }
      }
      count++;
    }
  }
  assert.ok(count>=218&&uneven/acrossCount<.01);
});
