import test from 'node:test';
import assert from 'node:assert/strict';
import { ROAD, ROADS, JUNCTIONS, ROAD_WIDTH, ROAD_LIFT, ROAD_FOOTPRINT, roadLength, sampleRoadRange, roadFootprints, roadMarkingFootprints, isOnRoad, drivingHeight, terrainHeight } from '../src/world.js';
import { indexFootprints, polygonArea, surfaceTiles, meshFromTiles, intersectConvex, pointInConvex, terrainTriangles } from '../src/road-surface.js';
import { sampleVehicleGround } from '../src/vehicle-ground.js';
const close=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<=t,a+' != '+b);
const tiles=surfaceTiles(ROAD_FOOTPRINT);
const byCell=new Map();
for(const tile of tiles){
  const key=tile.x+','+tile.z;
  if(!byCell.has(key))byCell.set(key,[]);
  byCell.get(key).push(tile);
}
const paved=(x,z)=>byCell.get(Math.floor(x)+','+Math.floor(z))?.some(t=>t.polygons.some(p=>pointInConvex(p,x,z)))??false;

test('malha contém centro e largura das vias inclusive nas curvas e junções',()=>{
  assert.equal(ROADS.length,4);
  for(const road of ROADS)for(const p of sampleRoadRange(road,0,roadLength(road),.31)){
    close(Math.hypot(p.tx,p.tz),1);
    for(const offset of [-3.2,0,3.2]){
      const x=p.x-p.tz*offset,z=p.z+p.tx*offset;
      assert.ok(isOnRoad(x,z),road.id+' '+x+','+z);
      assert.ok(paved(x,z),'furo na malha '+road.id+' '+x+','+z);
    }
  }
  for(const node of JUNCTIONS)for(let angle=0;angle<2*Math.PI;angle+=.1){
    const x=node.x+3.4*Math.cos(angle),z=node.z+3.4*Math.sin(angle);
    assert.ok(paved(x,z),'furo no nó '+node.id);
    close(drivingHeight(x,z),terrainHeight(x,z)+ROAD_LIFT);
  }
});
test('peças do asfalto são disjuntas e contidas nos triângulos do terreno',()=>{
  for(const tile of tiles){
    let area=0;
    for(let i=0;i<tile.polygons.length;i++){
      const p=tile.polygons[i];area+=polygonArea(p);
      close(polygonArea(intersectConvex(p,tile.triangle)),polygonArea(p),1e-7);
      for(let j=i+1;j<tile.polygons.length;j++){
        const overlap=intersectConvex(p,tile.polygons[j]);
        assert.ok(polygonArea(overlap)<1e-7,'triângulos sobrepostos');
      }
    }
    assert.ok(area<=.5000001);
  }
});
test('triângulos de asfalto acompanham exatamente o relevo, inclusive nos cruzamentos',()=>{
  const mesh=meshFromTiles(tiles,terrainHeight,ROAD_LIFT);
  assert.ok(mesh.indices.length/3<30000);
  for(let i=0;i<mesh.indices.length;i+=3){
    const [a,b,c]=mesh.indices.slice(i,i+3).map(id=>mesh.positions.slice(id*3,id*3+3));
    const x=(a[0]+b[0]+c[0])/3,y=(a[1]+b[1]+c[1])/3,z=(a[2]+b[2]+c[2])/3;
    close(y,terrainHeight(x,z)+ROAD_LIFT,1e-7);
    const crossY=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    assert.ok(crossY>0,'face invertida');
  }
});
test('marcações não atravessam as junções nem saem do asfalto',()=>{
  const {edges,centers}=roadMarkingFootprints();
  const exclusions=indexFootprints(roadFootprints(ROADS,.25));
  for(const footprints of [edges,centers]){
    const markings=surfaceTiles(indexFootprints(footprints),exclusions);
    assert.ok(markings.length>100);
    for(const tile of markings)for(const poly of tile.polygons){
      const x=poly.reduce((v,p)=>v+p.x,0)/poly.length,z=poly.reduce((v,p)=>v+p.z,0)/poly.length;
      assert.ok(paved(x,z));
      for(const node of JUNCTIONS)assert.ok(Math.hypot(x-node.x,z-node.z)>ROAD_WIDTH/2-.05);
      // Nenhuma pintura pode ocupar área que pertence a um nó.
      for(const e of exclusions.get(tile.x+','+tile.z)?.entries??[]){
        if(e.roadId.startsWith('junction:'))assert.ok(polygonArea(intersectConvex(poly,e.polygon))<1e-7);
      }
    }
  }
});
test('cruzamento fica em aclive e bifurcação conecta subida e descida sem degraus',()=>{
  const crossing=JUNCTIONS[0],fork=JUNCTIONS[1];
  const p=sampleVehicleGround({...crossing,yaw:0},drivingHeight);
  assert.ok(p.grade>.1);
  const diagonal=sampleVehicleGround({...crossing,yaw:Math.atan2(2,1)},drivingHeight);
  assert.ok(diagonal.grade>.04);
  const altitude=drivingHeight(fork.x,fork.z);
  const upper=ROADS[2],lower=ROADS[3];
  const endUpper=sampleRoadRange(upper,0,roadLength(upper)).at(-1);
  const endLower=sampleRoadRange(lower,0,roadLength(lower)).at(-1);
  assert.ok(drivingHeight(endUpper.x,endUpper.z)>altitude+.5);
  assert.ok(drivingHeight(endLower.x,endLower.z)<altitude-3);
  // Ao longo do eixo inteiro, a altura é contínua e o aclive razoável.
  for(const road of ROADS){
    const samples=sampleRoadRange(road,0,roadLength(road),.25);
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1],b=samples[i];
      const slope=Math.abs(drivingHeight(b.x,b.z)-drivingHeight(a.x,a.z))/Math.hypot(b.x-a.x,b.z-a.z);
      assert.ok(slope<.19,'desnível inesperado: '+road.id+' '+slope);
    }
  }
});
