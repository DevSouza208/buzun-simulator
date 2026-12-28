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

test('oito estilos de loja têm vitrines, entradas e letreiros sem obstrução',async()=>{
  const {shopFront,shopKind,shopTerraces}=await import('../src/shop-design.js');
  const {facade}=await import('../src/orla.js');
  const lots=beachfrontLots(getOfficialNetwork()).filter(l=>l.shop!=null);
  const kinds=new Set();
  for(const lot of lots){
    const design=shopFront(lot),{sign,parts}=design;
    kinds.add(shopKind(lot.shop));
    assert.ok(parts.length>15&&parts.length<=58);
    assert.ok(sign.w<=lot.width&&sign.y+sign.h/2<3.98);
    for(const p of parts){
      assert.ok([p.x,p.y,p.z,p.w,p.h,p.d,p.color,p.pitch].every(Number.isFinite));
      assert.ok(p.w>0&&p.h>0&&p.d>0);
      // No part overlaps the sign plane in front of the text.
      assert.ok(!(p.z+p.d/2>sign.z&&Math.abs(p.x-sign.x)<(p.w+sign.w)/2&&Math.abs(p.y-sign.y)<(p.h+sign.h)/2),lot.id);
      if(p.ground){
        assert.ok(shopTerraces(lot).some(t=>Math.abs(p.x-t.x)+p.w/2<=t.w/2+.001&&Math.abs(p.z-t.z)+p.d/2<=t.d/2+.001),lot.id);
        assert.ok(Math.abs(p.x)-p.w/2>1.4);
      }
    }
    const oldParts=[];
    facade(lot.model,(x,y,z,w,h,d)=>oldParts.push({x,y,z,w,h,d}),lot.shop);
    for(const p of oldParts){
      assert.ok(!(p.z+p.d/2>lot.depth/2+sign.z&&Math.abs(p.x-sign.x)<(p.w+sign.w)/2&&Math.abs(p.y-sign.y)<(p.h+sign.h)/2),lot.id);
    }
    if(lot.shopSignOnly)assert.ok(!parts.some(p=>p.ground));
    if(!isTerraceShop(lot.shop))assert.equal(shopTerraces(lot).length,0);
  }
  assert.equal(kinds.size,8);
});
