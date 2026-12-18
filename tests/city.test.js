import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CITY_MODELS } from '../src/city-models.js';
import { createCityLayout, districtAt, rectangle, indexCity, collidesWithCity, stopAtBuilding, SIDEWALK_WIDTH } from '../src/city-layout.js';
import { SPAWN, ROADS, roadFootprints, terrainHeight } from '../src/world.js';
import { indexFootprints, intersectConvex, polygonArea, surfaceTiles } from '../src/road-surface.js';
const lots=createCityLayout(),city=indexCity(lots);

test('cidade tem setores residenciais, comerciais e industriais, com lotes determinísticos',()=>{
  assert.ok(lots.length>=70);
  assert.deepEqual(createCityLayout(),lots);
  assert.equal(new Set(lots.map(l=>l.id)).size,lots.length);
  for(const category of ['residential','commercial','industrial'])
    assert.ok(lots.filter(l=>l.model.category===category).length>=3,category);
  for(const l of lots)assert.equal(districtAt(l.x,l.z),l.model.category);
  assert.equal(districtAt(-90,15),'industrial');
  assert.equal(districtAt(0,-42),'commercial');
  assert.equal(districtAt(-40,35),'residential');
});
test('lotes respeitam calçadas, asfalto e outros lotes',()=>{
  const index=indexFootprints(roadFootprints(ROADS,SIDEWALK_WIDTH));
  for(let i=0;i<lots.length;i++){
    const l=lots[i],poly=l.lotPolygon;
    for(const p of poly){
      assert.ok(terrainHeight(p.x,p.z)<=l.base+.3);
    }
    for(const [key,cell] of indexFootprints([{polygon:poly,roadId:l.id}])){
      for(const road of index.get(key)?.entries??[])
        assert.equal(intersectConvex(poly,road.polygon).length,0,l.id);
    }
    for(let j=0;j<i;j++)assert.equal(intersectConvex(poly,lots[j].lotPolygon).length,0);
  }
});
test('spawn está livre, todos os prédios colidem mesmo sem modelo carregado',()=>{
  assert.equal(collidesWithCity(city,SPAWN.x,SPAWN.z,SPAWN.yaw),false);
  for(const l of lots)assert.equal(collidesWithCity(city,l.x,l.z,0),true);
  assert.equal(collidesWithCity(city,1000,1000,0),false);
  assert.equal([...city.byChunk.values()].flat().length,lots.length);
});
test('colisão bloqueia avanço, odômetro e velocidade sem alterar a marcha',()=>{
  const l=lots[0],p={x:SPAWN.x,z:SPAWN.z,yaw:0,distance:10};
  const state={...p,x:l.x,z:l.z,distance:11,speed:6,gear:'D'};
  assert.equal(stopAtBuilding(state,p,city),true);
  assert.equal(state.x,p.x);assert.equal(state.z,p.z);
  assert.equal(state.distance,10);assert.equal(state.speed,0);assert.equal(state.gear,'D');
  assert.equal(stopAtBuilding(state,p,city),false);
});
test('metadados correspondem aos GLBs e texturas locais',()=>{
  for(const model of CITY_MODELS){
    const base=new URL('../assets/kenney/'+model.id+'.glb',import.meta.url);
    const bytes=readFileSync(base);
    assert.equal(bytes.toString('utf8',0,4),'glTF');
    const data=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    const primitives=data.meshes.flatMap(m=>m.primitives);
    const acc=primitives.map(p=>data.accessors[p.attributes.POSITION]);
    const dimensions=[0,1,2].map(i=>(Math.max(...acc.map(a=>a.max[i]))-Math.min(...acc.map(a=>a.min[i])))*model.scale);
    dimensions.forEach((size,i)=>assert.ok(Math.abs(size-[model.width,model.height,model.depth][i])<.00002));
    for(const image of data.images)assert.ok(readFileSync(new URL(image.uri,base)).length>0);
  }
});
test('calçada recortada exclui asfalto inclusive nas junções',()=>{
  const road=indexFootprints(roadFootprints());
  const sidewalk=indexFootprints(roadFootprints(ROADS,SIDEWALK_WIDTH).map(e=>({...e,roadId:'sidewalk'})));
  const tiles=surfaceTiles(sidewalk,road);
  assert.ok(tiles.length>500);
  for(const tile of tiles)for(const poly of tile.polygons)
    for(const entry of road.get(tile.x+','+tile.z)?.entries??[])
      assert.equal(intersectConvex(poly,entry.polygon).length,0);
});
