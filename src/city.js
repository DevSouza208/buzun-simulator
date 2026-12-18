import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { createChunkStream, chunkKey } from './chunks.js?v=0.0.16';

// Modelos GLB são carregados uma vez por tipo; cada chunk usa instâncias
// que compartilham geometria e materiais. A direção não depende da rede.
export function createCity(scene,index,{shadows=true}={}){
  const group=new THREE.Group();group.name='city-chunks';scene.add(group);
  const unitBox=new THREE.BoxGeometry(1,1,1);
  const foundationMaterial=new THREE.MeshLambertMaterial({color:'#a9aaa0'});
  const fallbackMaterials=Object.fromEntries(Object.entries({
    residential:'#ddc3a1',commercial:'#899da9',industrial:'#988e80'
  }).map(([k,v])=>[k,new THREE.MeshLambertMaterial({color:v})]));
  const cache=new Map(),helper=new THREE.Object3D();
  let loaderPromise;
  function load(model){
    if(!cache.has(model.id)){
      loaderPromise??=import('https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js')
        .then(({GLTFLoader})=>new GLTFLoader());
      const task=loaderPromise.then(loader=>loader.loadAsync(
        new URL('../assets/kenney/'+model.id+'.glb',import.meta.url).href
      )).then(({scene:source})=>{
        source.updateMatrixWorld(true);
        const bbox=new THREE.Box3().setFromObject(source);
        const center=bbox.getCenter(new THREE.Vector3()),parts=[];
        if(bbox.isEmpty())throw new Error('Modelo sem geometria');
        source.traverse(object=>{
          if(!object.isMesh)return;
          const geometry=object.geometry.clone().applyMatrix4(object.matrixWorld);
          geometry.translate(-center.x,-bbox.min.y,-center.z);
          const convert=mat=>new THREE.MeshLambertMaterial({
            color:mat.color?.clone()??0xffffff,map:mat.map??null,side:mat.side,
            transparent:mat.transparent,opacity:mat.opacity,alphaTest:mat.alphaTest,
            vertexColors:mat.vertexColors
          });
          parts.push({geometry,material:Array.isArray(object.material)?object.material.map(convert):convert(object.material)});
        });
        if(!parts.length)throw new Error('Modelo sem malhas');
        return parts;
      }).catch(error=>{
        console.warn('Buzun: modelo indisponível, mantendo edifício de reserva:',model.id,error);
        return null;
      });
      cache.set(model.id,task);
    }
    return cache.get(model.id);
  }
  function instance(parent,geometry,material,lots,transform,castShadow=shadows){
    const mesh=new THREE.InstancedMesh(geometry,material,lots.length);
    lots.forEach((lot,i)=>{
      const {position,scale}=transform(lot);
      helper.position.set(...position);helper.scale.set(...scale);helper.rotation.set(0,lot.yaw,0);
      helper.updateMatrix();mesh.setMatrixAt(i,helper.matrix);
    });
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
    mesh.castShadow=castShadow;mesh.receiveShadow=true;parent.add(mesh);
    return mesh;
  }
  function showModel(parent,model,lots){
    const placeholder=instance(parent,unitBox,fallbackMaterials[model.category],lots,l=>({
      position:[l.x,l.base+model.height/2,l.z],scale:[model.width,model.height,model.depth]
    }));
    load(model).then(parts=>{
      if(!parts||!parent.parent)return;
      parent.remove(placeholder);placeholder.dispose();
      for(const part of parts)instance(parent,part.geometry,part.material,lots,l=>({
        position:[l.x,l.base,l.z],scale:[model.scale,model.scale,model.scale]
      }));
    });
  }
  const stream=createChunkStream({
    create(cx,cz){
      const lots=index.byChunk.get(chunkKey(cx,cz));
      if(!lots?.length)return null;
      const chunk=new THREE.Group();chunk.name='city:'+cx+','+cz;group.add(chunk);
      instance(chunk,unitBox,foundationMaterial,lots,l=>({
        position:[l.x,(l.base+l.bottom)/2,l.z],scale:[l.model.width,l.base-l.bottom,l.model.depth]
      }),false);
      const models=new Map();
      for(const lot of lots){
        if(!models.has(lot.model.id))models.set(lot.model.id,[]);
        models.get(lot.model.id).push(lot);
      }
      for(const items of models.values())showModel(chunk,items[0].model,items);
      return chunk;
    },
    dispose(chunk){
      if(!chunk)return;
      group.remove(chunk);
      // Dispose somente dados específicos de cada instância. Modelos e
      // materiais compartilhados continuam no cache para o próximo chunk.
      for(const object of chunk.children)object.dispose();
    }
  });
  return {update:stream.update};
}
