import test from 'node:test';
import assert from 'node:assert/strict';
import {shops,SHOP_ATLAS,shopTile,shopUV,isTerraceShop} from '../src/boulevard.js';
import {frontages} from '../src/orla.js';
import {getOfficialNetwork} from '../src/official-roads.js';
import {beachfrontLots} from '../src/official-city-layout.js';

test('todas as marcas têm célula legível e exclusiva no atlas compartilhado',()=>{
  const {width,height,tileW,tileH}=SHOP_ATLAS;
  assert.equal(shops.length,72);
  assert.equal(new Set(shops.map(s=>s[0])).size,shops.length);
  const tiles=new Set();
  for(let i=0;i<shops.length;i++){
    const {x,y}=shopTile(i);
    assert.ok(x>=0&&y>=0&&x+tileW<=width&&y+tileH<=height);
    assert.ok(!tiles.has(x+','+y));tiles.add(x+','+y);
    for(const u of [0,1])for(const v of [0,1]){
      const [a,b]=shopUV(i,u,v);
      assert.ok(a>x/width&&a<(x+tileW)/width);
      assert.ok(b>1-(y+tileH)/height&&b<1-y/height);
    }
  }
  assert.ok(isTerraceShop(shops.findIndex(s=>s[0]==='McDÔNIBUS')));
  assert.ok(!isTerraceShop(shops.findIndex(s=>s[0]==='BUSBANK')));
});
test('o mapa distribui todas as marcas nas fachadas existentes e preserva a catedral',()=>{
  const network=getOfficialNetwork(),lots=beachfrontLots(network),again=beachfrontLots(network);
  const signed=lots.filter(l=>l.shop!=null);
  assert.equal(new Set(signed.map(l=>l.shop)).size,shops.length);
  assert.deepEqual(signed.map(l=>[l.id,l.shop]),again.filter(l=>l.shop!=null).map(l=>[l.id,l.shop]));
  assert.ok(signed.filter(l=>l.roadIndex===2).length>40);
  assert.ok(signed.filter(l=>l.roadIndex===3||l.roadIndex===4).length>70);
  assert.ok(signed.filter(l=>[0,1,5].includes(l.roadIndex)).every(l=>l.shopSignOnly));
  assert.ok(signed.some(l=>l.shopSignOnly));
  assert.equal(frontages().find(l=>l.id==='catedral-da-luz').shop,undefined);
});
