import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITY_MODELS } from '../src/city-models.js';
import { facadeSize, localToWorld, accessGeometry, accessHeightAt } from '../src/city-access.js';
import { createCityLayout, cityGroundHeight, indexCity, SIDEWALK_WIDTH } from '../src/city-layout.js';
import { ROAD_FOOTPRINT, ROADS, ROAD_LIFT, pointOnRoad, roadFootprints, terrainHeight } from '../src/world.js';
import { indexFootprints, isCovered, intersectConvex } from '../src/road-surface.js';
const lots=createCityLayout(), index=indexCity(lots);
const sidewalk=indexFootprints(roadFootprints(ROADS,SIDEWALK_WIDTH));
const close=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);

test('catálogo tem fachada medida e entradas dentro das dimensões do modelo',()=>{
  for(const model of CITY_MODELS){
    const {width,depth}=facadeSize(model);
    assert.ok(model.entrances.length);
    for(const door of model.entrances){
      assert.ok(Math.abs(door.x)+door.width/2<=width/2+.01,model.id);
      assert.ok((door.rear?door.z<0:door.z>0)&&Math.abs(door.z)<=depth/2+.01,model.id);
      assert.ok(door.sill>=0&&door.sill<2);
    }
  }
});
test('frente do lote aponta para sua própria rua e rampas começam nas entradas',()=>{
  for(const lot of lots){
    const road=ROADS.find(r=>r.id===lot.roadId);
    const s=Number(lot.id.split(':').at(-1)),p=pointOnRoad(road,s);
    const front=localToWorld(lot,0,1);
    assert.ok((front.x-lot.x)*(p.x-lot.x)+(front.z-lot.z)*(p.z-lot.z)>0);
    assert.equal(lot.accesses.length,lot.model.entrances.length);
    for(const a of lot.accesses){
      const [u,v]=a.sections[0],expected=localToWorld(lot,a.door.x,a.door.z-(a.door.rear?-1:1)*.025);
      close((u.x+v.x)/2,expected.x);close((u.z+v.z)/2,expected.z);
      close(u.y,lot.base+a.door.sill+.012);
      assert.ok(a.slope<=.35);
      for(const p of a.sections.at(-1)){
        if(!a.door.rear)assert.ok(isCovered(sidewalk,p.x,p.z));
        assert.ok(!isCovered(ROAD_FOOTPRINT,p.x,p.z));
        close(p.y,terrainHeight(p.x,p.z)+(a.door.rear?.04:ROAD_LIFT+.02));
      }
    }
  }
});
test('rampas não invadem asfalto nem outras construções',()=>{
  for(const lot of lots)for(const a of lot.accesses)for(const poly of a.polygons){
    for(const [key] of indexFootprints([{polygon:poly,roadId:'access'}]))
      for(const entry of ROAD_FOOTPRINT.get(key)?.entries??[])
        assert.equal(intersectConvex(poly,entry.polygon).length,0);
    for(const other of lots)if(other!==lot)assert.equal(intersectConvex(poly,other.polygon).length,0);
  }
});
test('malha de rampas e altura física usam as mesmas superfícies',()=>{
  for(const lot of lots)for(const a of lot.accesses){
    const mesh=accessGeometry([a]);assert.ok(mesh.indices.length>0);
    assert.ok(mesh.positions.every(Number.isFinite));
    for(const tri of a.triangles){
      const x=tri.reduce((s,p)=>s+p.x,0)/3,z=tri.reduce((s,p)=>s+p.z,0)/3,y=tri.reduce((s,p)=>s+p.y,0)/3;
      close(accessHeightAt(a,x,z),y);
      assert.ok(cityGroundHeight(index,x,z)>=y-1e-6);
    }
  }
  close(cityGroundHeight(index,500,500),terrainHeight(500,500));
});
