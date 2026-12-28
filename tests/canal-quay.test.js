import test from 'node:test';
import assert from 'node:assert/strict';
import {getOfficialNetwork,officialDrivingHeight,BRIDGE_LEVEL} from '../src/official-roads.js';
import {beachfrontLots,officialCityElevation,officialCityTerrainHeight} from '../src/official-city-layout.js';
import {createEdits,emptyEdits} from '../src/map-edits.js';
import {attachWalks} from '../src/walk-network.js';
import {canalX,CANAL_HALF_WIDTH} from '../src/canal-avenues.js';
import {shops} from '../src/boulevard.js';
import {chunkAt,chunkKey} from '../src/chunks.js';
import {pointInConvex} from '../src/road-surface.js';
const network=getOfficialNetwork(),lots=beachfrontLots(network),index=createEdits(lots,network,emptyEdits()).index;
const height=(x,z)=>officialCityTerrainHeight(x,z,index,network);
attachWalks(network,index,height,(x,z)=>officialCityElevation(x,z,index,network));
test('margem da Orla Oeste apoia a fundação inteira da livraria Folha e o acesso à calçada',()=>{
  const lot=lots.find(l=>l.id==='official-lot-2');
  assert.equal(shops[lot.shop][0],'FOLHA');
  for(let x=lot.bounds.minX;x<=lot.bounds.maxX;x+=.5)
    for(let z=lot.bounds.minZ;z<=lot.bounds.maxZ;z+=.5){
      assert.ok(height(x,z)>=lot.bottom-.06,'ground '+x+','+z);
      assert.ok(height(x,z)<=lot.base+.02);
    }
  for(let x=-744;x<=lot.x;x++)for(let z=-30;z<=-10;z++)assert.ok(height(x,z)>3.1);
  assert.ok(index.accessFor(lot).length&&index.accessFor(lot)[0].slope<.15);
});
test('contenção preserva o canal aberto e não invade o tabuleiro das pontes',()=>{
  for(let z=-95;z<=0;z+=5){
    const x=canalX(z);
    for(let d=-CANAL_HALF_WIDTH;d<=CANAL_HALF_WIDTH;d++)assert.ok(height(x+d,z)<0);
    assert.ok(height(x+CANAL_HALF_WIDTH+3,z)>0);
  }
  for(const z of [0,-110]){
    assert.ok(officialDrivingHeight(canalX(z),z,network)>=BRIDGE_LEVEL);
    assert.ok(height(canalX(z),z)<0);
  }
  const wall=[...index.siteChunks.values()].flat().filter(p=>p.solid&&p.x===-744&&p.z<-12);
  assert.equal(wall.length,7);
  for(const p of wall){
    const c=chunkAt(p.x,p.z),key=chunkKey(c.x,c.z);
    assert.ok(index.collisionChunks.get(key).some(o=>o.shape==='box'&&pointInConvex(o.polygon,p.x,p.z)));
    assert.ok(!network.asphalt.get(key)?.some(e=>pointInConvex(e.polygon,p.x,p.z)));
  }
});
