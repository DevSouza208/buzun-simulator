import * as T from 'three';
import {createTextureStreaming,distanceToBounds,worldTexture} from './texture-streaming.js?v=0.0.174';
import {frustumPlanes,withCulledRoots} from './frustum.js?v=0.0.174';

// Only roots containing static, chunk-local geometry. Never cull the sky,
// water, lights, player, editor markers or the globally batched NPC traffic.
export const CULL_GROUPS=Object.freeze(['terrain-chunks','city-chunks','official-road-chunks','test-road-chunks']);
export function createFrustumCulling(renderer,scene,sun,{mobile=false}={}){
  const cache=new WeakMap(),box=new T.Box3(),vp=new T.Matrix4();
  const textureStream=createTextureStreaming({budgetMB:mobile?16:32}),textureCache=new WeakMap(),eye=new T.Vector3();
  function texturesFor(root){
    const revision=root.userData.cullRevision??0,saved=textureCache.get(root);
    if(saved?.revision===revision&&saved.children===root.children.length)return saved.textures;
    const textures=new Set();
    root.traverse(o=>{
      if(!o.isMesh)return;
      for(const material of Array.isArray(o.material)?o.material:[o.material]){
        for(const name of ['map','emissiveMap'])if(worldTexture(material?.[name]))textures.add(material[name]);
      }
    });
    textureCache.set(root,{revision,children:root.children.length,textures});
    return textures;
  }
  function prepareTextures(camera,now){
    textureStream.tick(now,()=>{
      camera.updateWorldMatrix(true,false);camera.getWorldPosition(eye);
      const point=eye.toArray(),demand=new Map();
      for(const group of scene.children){
        if(!CULL_GROUPS.includes(group.name)||!group.visible)continue;
        for(const root of group.children){
          if(!root.visible)continue;
          const textures=texturesFor(root);
          if(!textures.size)continue;
          const distance=distanceToBounds(boundsFor(root),point);
          for(const texture of textures)demand.set(texture,Math.min(demand.get(texture)??Infinity,distance));
        }
      }
      return demand;
    });
  }
  let mainStats={tested:0,visible:0,culled:0,shadowProtected:0},reflectionStats=mainStats;
  function planesFor(camera){
    camera.updateWorldMatrix(true,false);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    return frustumPlanes(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  function boundsFor(root){
    // Most chunks never move. The only asynchronously replaced geometry is
    // imported city models; their builders bump cullRevision as they arrive.
    const revision=root.userData.cullRevision??0;
    const saved=cache.get(root);
    if(saved?.revision===revision&&saved.children===root.children.length)return saved.bounds;
    box.setFromObject(root);
    const bounds=box.isEmpty()?null:{min:box.min.toArray(),max:box.max.toArray()};
    cache.set(root,{revision,children:root.children.length,bounds});
    return bounds;
  }
  function shadowFrustum(){
    // The renderer updates the directional shadow camera during render().
    // Update its matrices first so the coarse rejection uses the same view.
    if(!renderer.shadowMap.enabled||!sun?.castShadow||
        (!renderer.shadowMap.autoUpdate&&!renderer.shadowMap.needsUpdate))return null;
    sun.updateWorldMatrix(true,false);sun.target.updateWorldMatrix(true,false);
    sun.shadow.updateMatrices(sun);
    return planesFor(sun.shadow.camera);
  }
  function render(world,camera,pass='main'){
    // Post-process screen quads are not world geometry.
    if(world!==scene){renderer.render(world,camera);return;}
    const view=planesFor(camera),shadow=shadowFrustum(),roots=[];
    for(const group of scene.children){
      if(!CULL_GROUPS.includes(group.name)||!group.visible)continue;
      for(const root of group.children){
        // Only city buildings currently cast shadows. Preserve any city
        // root inside the light's frustum even when outside the view.
        roots.push({root,bounds:boundsFor(root),castsShadow:group.name==='city-chunks'});
      }
    }
    const stats=withCulledRoots(roots,view,shadow,()=>renderer.render(world,camera));
    if(pass==='reflection')reflectionStats=stats;else mainStats=stats;
  }
  return {render,prepareTextures,get textures(){return textureStream.stats;},get main(){return mainStats;},get reflection(){return reflectionStats;}};
}

