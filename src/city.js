import {screenMaterial,screensForChunk} from './light-square.js?v=0.0.116';
import {signMaterial,shopsForChunk} from './storefronts.js?v=0.0.116';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import {frondGeometry,parasolGeometry} from './seafront-materials.js?v=0.0.116';
import {facade} from './orla.js?v=0.0.116';
import {props,keyOf} from './map-edits.js?v=0.0.116';
import { accessGeometry } from './city-access.js?v=0.0.116';
import { terrainHeight } from './world.js?v=0.0.116';
import { landscapeChunk } from './official-landscape.js?v=0.0.116';
import { createChunkStream, chunkKey } from './chunks.js?v=0.0.116';

// Modelos GLB são carregados uma vez por tipo; cada chunk usa instâncias
// que compartilham geometria e materiais. A direção não depende da rede.
export function createCity(scene,index,{shadows=true,heightAt=terrainHeight,network=null,shore=null}={}){
  const group=new THREE.Group();group.name='city-chunks';scene.add(group);
  const unitBox=new THREE.BoxGeometry(1,1,1);
  const shopSigns=network?.beachfront?signMaterial():null;
  const screens=shopSigns?screenMaterial():null;
  const shapes={crown:new THREE.IcosahedronGeometry(.5,0),box:unitBox,round:new THREE.CylinderGeometry(.5,.5,1,20),cone:parasolGeometry(),frond:frondGeometry()};
  const foliage=new THREE.MeshLambertMaterial({side:THREE.DoubleSide});
  const parasol=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true});
  const siteMaterial=new THREE.MeshStandardMaterial({roughness:.82});
  const accessMaterial=new THREE.MeshLambertMaterial({color:'#b6b4a8',side:THREE.DoubleSide});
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
      const {position,scale,yaw=lot.yaw}=transform(lot);
      helper.position.set(...position);helper.scale.set(...scale);helper.rotation.set(0,yaw,0);
      helper.updateMatrix();mesh.setMatrixAt(i,helper.matrix);
    });
    mesh.userData.items=lots;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
    mesh.castShadow=typeof castShadow==='function'?castShadow():castShadow;
    if(typeof castShadow==='function')mesh.userData.buildingShadow=true;
    mesh.receiveShadow=true;parent.add(mesh);
    return mesh;
  }
  function showModel(parent,model,lots){
    const placeholder=instance(parent,unitBox,fallbackMaterials[model.category],lots,l=>({
      position:[l.x,l.base+model.height/2,l.z],scale:[l.width,model.height,l.depth]
    }));
    load(model).then(parts=>{
      if(!parts||!parent.parent)return;
      parent.remove(placeholder);placeholder.dispose();
      for(const part of parts)instance(parent,part.geometry,part.material,lots,l=>({
        position:[l.x,l.base,l.z],scale:[model.scale,model.scale,model.scale],yaw:l.yaw+model.frontYaw
      }));
    });
  }
  function showLandscape(parent,items){
    const groups=new Map();
    for(const item of items){const id=item.model.id;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(item);}
    for(const list of groups.values())load(list[0].model).then(parts=>{
      if(!parts||!parent.parent)return;
      for(const part of parts)instance(parent,part.geometry,part.material,list,l=>({
        position:[l.x,l.y,l.z],scale:[l.scale,l.scale,l.scale],yaw:l.yaw
      }),false);
    });
  }
  const stream=createChunkStream({
    deferred:true,
    create(cx,cz){
      const lots=index.byChunk.get(chunkKey(cx,cz))??[];
      const edits=index.objects?.get(chunkKey(cx,cz))??[];
      const landscape=network&&!network.beachfront?landscapeChunk(cx,cz,index,network,heightAt).filter(o=>!index.removed?.has(keyOf(o))&&!index.coveredByEdit?.(o)):[];
      for(const o of edits)if(o.type==='prop'){
        const model=props[o.modelIndex];
        landscape.push({...o,model,scale:model.scale,y:heightAt(o.x,o.z)});
      }

      const sites=index.siteChunks?.get(chunkKey(cx,cz))??[];
      if(!lots.length&&!landscape.length&&!sites.length)return null;
      const chunk=new THREE.Group();chunk.name='city:'+cx+','+cz;group.add(chunk);
      const modules=[];
      for(const lot of lots)if(lot.model.modular){
        const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
        facade(lot.model,(x,y,z,w,h,d,color,finish=0,pitch=0)=>modules.push({
          shape:'box',x:lot.x+c*x+s*z,z:lot.z-s*x+c*z,w,h,d,color,
          y:y-h/2,base:lot.base,angle:0,yaw:lot.yaw,lot,finish,pitch
        }),lot.shop);
      }
      if(shopSigns)shopsForChunk(chunk,lots,shopSigns,modules,network);
      if(screens)screensForChunk(chunk,lots,screens,modules);
      for(const [shape,geometry] of Object.entries(shapes)){
        const parts=sites.filter(o=>o.shape===shape);
        if(shape==="box")parts.push(...modules);
        if(!parts.length)continue;
        const building=shape==='box'&&modules.length&&shore;
        const material=building?shore.building:shape==='frond'||shape==='crown'?foliage:shape==='cone'?parasol:siteMaterial;
        const mesh=new THREE.InstancedMesh(building?geometry.clone():geometry,material,parts.length);
        if(building){
          mesh.geometry.setAttribute('finishKind',new THREE.InstancedBufferAttribute(Float32Array.from(parts,o=>o.finish??0),1));
          mesh.userData.ownGeometry=true;
        }
        parts.forEach((o,i)=>{
          const base=Array.isArray(o.base)?heightAt(...o.base):o.base??heightAt(o.x,o.z);
          helper.position.set(o.x,base+o.y+o.h/2,o.z);
          helper.rotation.set(o.pitch??0,o.yaw??0,o.angle??0,'YXZ');
          helper.scale.set(o.w,o.h,o.d);
          helper.updateMatrix();
          mesh.setMatrixAt(i,helper.matrix);
          mesh.setColorAt(i,new THREE.Color(o.color));
        });
        if(parts.some(o=>o.lot))mesh.userData.items=parts.map(o=>o.lot);
        mesh.castShadow=typeof shadows==='function'?shadows():shadows;mesh.userData.buildingShadow=true;mesh.receiveShadow=true;chunk.add(mesh);
      }
      if(lots.length)instance(chunk,unitBox,foundationMaterial,lots,l=>({
        position:[l.x,(l.base+l.bottom)/2,l.z],scale:[l.width,l.base-l.bottom,l.depth],yaw:l.yaw
      }),false);
      if(!network){
        const paths=lots.flatMap(l=>index.accessFor?index.accessFor(l):l.accesses);
        const data=accessGeometry(paths,heightAt);
        const geometry=new THREE.BufferGeometry();
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
        geometry.setIndex(data.indices);geometry.computeVertexNormals();
        const accesses=new THREE.Mesh(geometry,accessMaterial);accesses.name='entrance-ramps';
        accesses.receiveShadow=true;chunk.add(accesses);
      }
      const models=new Map();
      for(const lot of lots){
        if(lot.model.modular)continue;
        if(!models.has(lot.model.id))models.set(lot.model.id,[]);
        models.get(lot.model.id).push(lot);
      }
      for(const items of models.values())showModel(chunk,items[0].model,items);
      showLandscape(chunk,landscape);
      // Static beachfront batches have world-space coordinates. Bound the
      // complete batch, including pieces that extend into adjacent blocks.
      if(network?.beachfront&&!models.size&&!landscape.length){
        const bounds=new THREE.Box3().setFromObject(chunk);
        // Only reject blocks with a valid extent. A malformed prop should
        // never hide all the other meshes in the same city block.
        if(!bounds.isEmpty()&&bounds.min.toArray().every(Number.isFinite)&&bounds.max.toArray().every(Number.isFinite))
          chunk.userData.extent=bounds;
      }
      return chunk;
    },
    dispose(chunk){
      if(!chunk)return;
      group.remove(chunk);
      // Dispose somente dados específicos de cada instância. Modelos e
      // materiais compartilhados continuam no cache para o próximo chunk.
      for(const object of chunk.children){
        if(object.isInstancedMesh){if(object.userData.ownGeometry)object.geometry.dispose();object.dispose();}
        else object.geometry.dispose();
      }
    }
  });
  const view=new THREE.Vector3();
  function cullBehind(camera){
    if(!network?.beachfront)return;
    if(camera)camera.getWorldDirection(view);
    for(const block of group.children){
      const b=block.userData.extent;
      if(!camera||!b||Math.abs(view.y)>.55){block.visible=true;continue;}
      // Use the support corner facing the camera's direction. Keep a
      // generous buffer for nearby shadow casters and road reflections.
      const x=(view.x>=0?b.max.x:b.min.x)-camera.position.x;
      const z=(view.z>=0?b.max.z:b.min.z)-camera.position.z;
      block.visible=x*view.x+z*view.z>=-42;
    }
  }
  return {cullBehind,invalidate:stream.invalidate,update:stream.update,pump:stream.pump,get remaining(){return stream.remaining;},get size(){return stream.size;},get targetSize(){return stream.targetSize;}};
}
