import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VEHICLE_CATALOG,DEFAULT_VEHICLE } from '../src/vehicle-catalog.js';
import { createVehicleState,stepVehicle } from '../src/driving.js';
import { sampleVehicleGround } from '../src/vehicle-ground.js';
import { createCityLayout,indexCity,collidesWithCity } from '../src/city-layout.js';
import { SPAWN } from '../src/world.js';
test('todos os 25 veículos completos, prévias e texturas existem e têm quatro rodas',()=>{
  assert.equal(VEHICLE_CATALOG.length,25);assert.equal(DEFAULT_VEHICLE.id,'sedan');
  assert.equal(new Set(VEHICLE_CATALOG.map(v=>v.id)).size,25);
  const root=new URL('../assets/kenney/vehicles/',import.meta.url);
  assert.ok(readFileSync(new URL('catalog.webp',root)).length>1000);
  for(const v of VEHICLE_CATALOG){
    const bytes=readFileSync(new URL(v.id+'.glb',root));
    assert.equal(bytes.toString('ascii',0,4),'glTF');
    const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    const front=doc.nodes.filter(n=>/^wheel-front-(left|right)$/.test(n.name));
    const rear=doc.nodes.filter(n=>/^wheel-back-(left|right)$/.test(n.name));
    assert.equal(front.length,2);assert.equal(rear.length,2);
    const wheelbase=(front[0].translation[2]-rear[0].translation[2])*v.scale;
    assert.ok(Math.abs(wheelbase-v.wheelbase)<.00002);
    assert.ok(v.width>0&&v.height>0&&v.length>v.wheelbase&&v.trackWidth>0);
    for(const img of doc.images)assert.ok(readFileSync(new URL(img.uri,root)).length>0);
  }
});
test('entre-eixos distintos mudam o raio de curva quando o restante da calibração é igual',()=>{
  const small=VEHICLE_CATALOG.find(v=>v.category==='Karts'),large=VEHICLE_CATALOG.find(v=>v.id==='firetruck');
  // Isola a geometria: os modelos reais agora têm resistências próprias.
  const a=createVehicleState({speed:5,gear:'N',vehicle:{...small,id:undefined}}),
    b=createVehicleState({speed:5,gear:'N',vehicle:{...large,id:undefined}});
  stepVehicle(a,{steer:1},.1);stepVehicle(b,{steer:1},.1);
  assert.ok(a.yawRate>b.yawRate);assert.equal(a.speed,b.speed);
  for(const vehicle of [small,large])assert.ok(Math.abs(sampleVehicleGround({x:0,z:0,yaw:0,vehicle},(x,z)=>-z*.2).grade-.2)<1e-8);
});
test('todos os veículos cabem no spawn; largura e comprimento influem na colisão',()=>{
  const lots=createCityLayout(),index=indexCity(lots);
  for(const v of VEHICLE_CATALOG)assert.equal(collidesWithCity(index,SPAWN.x,SPAWN.z,SPAWN.yaw,v),false,v.id);
  let found=false;
  const small=VEHICLE_CATALOG.find(v=>v.category==='Karts'),large=VEHICLE_CATALOG.find(v=>v.id==='firetruck');
  for(const l of lots){
    for(let offset=0;offset<3;offset+=.1){
      const x=l.bounds.maxX+offset,z=l.z;
      if(!collidesWithCity(index,x,z,0,small)&&collidesWithCity(index,x,z,0,large))found=true;
    }
  }
  assert.ok(found);
});
