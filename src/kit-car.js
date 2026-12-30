import {createSedan} from './sedan.js?v=0.0.188';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

let loaderPromise;
export async function createKitCar(profile){
  if(profile.id==='sedan')return createSedan(profile);
  loaderPromise??=import('https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js')
    .then(({GLTFLoader})=>new GLTFLoader())
    .catch(error=>{loaderPromise=null;throw error;});
  const loader=await loaderPromise;
  const {scene:source}=await loader.loadAsync(new URL('../assets/kenney/vehicles/'+profile.id+'.glb',import.meta.url).href);
  const car=new THREE.Group(),shell=new THREE.Group();
  car.name=profile.id;car.add(shell);shell.add(source);
  // Kenney aponta para +Z; Buzun aponta para -Z. O centro físico fica
  // no meio dos eixos; o piso coincide com a base das rodas.
  source.rotation.y=Math.PI;
  source.scale.setScalar(profile.scale);
  source.position.set(0,-profile.ground*profile.scale,profile.axleMid*profile.scale);
  source.updateMatrixWorld(true);
  const frontWheels=[],rollingWheels=[];
  const materials=new Map();
  function convert(mat){
    if(!materials.has(mat)){
      materials.set(mat,new THREE.MeshLambertMaterial({
        color:mat.color?.clone()??0xffffff,map:mat.map??null,side:mat.side,
        transparent:mat.transparent,opacity:mat.opacity,alphaTest:mat.alphaTest,vertexColors:mat.vertexColors
      }));
    }
    return materials.get(mat);
  }
  source.traverse(object=>{
    if(object.isMesh){
      const original=object.material;
      object.material=Array.isArray(original)?original.map(convert):convert(original);
      object.castShadow=true;object.receiveShadow=true;
    }
    if(/^wheel-(front|back)-(left|right)$/.test(object.name)){
      // Com YXZ o giro do pneu acontece em X local depois da direção.
      object.rotation.order='YXZ';
      if(object.name.startsWith('wheel-front'))frontWheels.push(object);
      const size=new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
      rollingWheels.push({object,radius:Math.max(.08,size.y/2)});
    }
  });
  for(const mat of materials.keys())mat.dispose();
  if(frontWheels.length!==2||rollingWheels.length!==4){
    disposeCar(car);throw new Error('Rodas do veículo não encontradas: '+profile.id);
  }
  // Normalize every imported wheel to the same +X axle in car space.
  // The mesh retains its authored world transform, including a mirrored
  // or 180-degree rotated GLB parent; steering and rolling live on the pivot.
  car.updateMatrixWorld(true);
  const inverse=new THREE.Matrix4().copy(car.matrixWorld).invert();
  for(const entry of rollingWheels){
    const object=entry.object,front=frontWheels.indexOf(object);
    const pivot=new THREE.Group();pivot.name=object.name+'-pivot';pivot.rotation.order='YXZ';
    pivot.position.setFromMatrixPosition(object.matrixWorld).applyMatrix4(inverse);
    car.add(pivot);pivot.updateMatrixWorld(true);pivot.attach(object);
    entry.object=pivot;
    if(front>=0)frontWheels[front]=pivot;
  }
  car.userData.shell=shell;car.userData.frontWheels=frontWheels;car.userData.rollingWheels=rollingWheels;
  return car;
}
export function disposeCar(car){
  const geometry=new Set(),materials=new Set(),textures=new Set();
  car.traverse(object=>{
    if(!object.isMesh)return;
    if(object.isInstancedMesh)object.dispose();
    geometry.add(object.geometry);
    for(const mat of Array.isArray(object.material)?object.material:[object.material]){
      materials.add(mat);
      if(mat.map)textures.add(mat.map);
    }
  });
  geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
}



