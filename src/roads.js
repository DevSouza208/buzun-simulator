import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { ROADS, ROAD_FOOTPRINT, ROAD_LIFT, terrainHeight, roadFootprints, roadMarkingFootprints } from './world.js?v=0.0.173';
import { SIDEWALK_WIDTH } from './city-layout.js?v=0.0.173';
import { createTrafficLayout } from './traffic.js?v=0.0.173';
import { createTrafficSignals } from './traffic-signals.js?v=0.0.173';
import { indexFootprints, surfaceTiles, meshFromTiles } from './road-surface.js?v=0.0.173';
import { createChunkStream,chunkAt,chunkKey } from './chunks.js?v=0.0.173';

// Test map keeps the same road geometry and timings, partitioned into
// the same 32m window as the official map rather than one permanent mesh.
export function createRoads(scene,traffic=createTrafficLayout()){
  const group=new THREE.Group();group.name='test-road-chunks';scene.add(group);
  const sidewalk=indexFootprints(roadFootprints(ROADS,SIDEWALK_WIDTH).map(entry=>({...entry,roadId:'sidewalk'})));
  const {edges,centers}=roadMarkingFootprints();
  const roadExclusions=roadFootprints(ROADS,.25);
  const markings=indexFootprints([...roadExclusions,...traffic.masks]);
  const layers=[
    ['sidewalks',sidewalk,'#b8b9ae',ROAD_LIFT+.016,ROAD_FOOTPRINT],
    ['asphalt',ROAD_FOOTPRINT,'#424a4b',ROAD_LIFT,null],
    ['edges',indexFootprints(edges),'#f1f0df',ROAD_LIFT+.012,markings],
    ['lane-markings',indexFootprints(centers),'#e0b953',ROAD_LIFT+.012,markings],
    ['crosswalks-and-stop-lines',indexFootprints([...traffic.crosswalks,...traffic.stopLines]),'#f1f0df',ROAD_LIFT+.012,indexFootprints(roadExclusions)]
  ].map(([name,index,color,lift,exclude])=>{
    const chunks=new Map();
    for(const [key,cell] of index){
      const c=chunkAt(cell.x,cell.z),id=chunkKey(c.x,c.z);
      if(!chunks.has(id))chunks.set(id,new Map());
      chunks.get(id).set(key,cell);
    }
    // This tiny authored test circuit never changes. Bake its finite
    // CPU templates once while loading, not on a driving frame. No
    // GPU buffers or scene objects exist until a chunk is requested.
    const templates=new Map();
    for(const [id,cells] of chunks){
      const data=meshFromTiles(surfaceTiles(cells,exclude),terrainHeight,lift);
      if(data.indices.length)templates.set(id,{positions:new Float32Array(data.positions),indices:new (data.positions.length/3>65535?Uint32Array:Uint16Array)(data.indices)});
    }
    return {name,templates,material:new THREE.MeshLambertMaterial({color,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})};
  });
  const shared=new Set(layers.map(l=>l.material)),signalChunks=new Map(),signals=new Set();
  for(const a of traffic.approaches.filter(a=>a.signal)){
    const c=chunkAt(a.signal.x,a.signal.z),key=chunkKey(c.x,c.z);
    if(!signalChunks.has(key))signalChunks.set(key,[]);
    signalChunks.get(key).push(a);
  }
  let time=0;
  const stream=createChunkStream({
    deferred:true,
    create(cx,cz){
      const key=chunkKey(cx,cz),approaches=signalChunks.get(key)??[];
      if(!approaches.length&&!layers.some(l=>l.templates.has(key)))return null;
      const root=new THREE.Group();root.name='test-road:'+key;group.add(root);
      for(const l of layers){
        const data=l.templates.get(key);if(!data)continue;
        const {positions,indices}=data;
        const geometry=new THREE.BufferGeometry();
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeVertexNormals();
        const mesh=new THREE.Mesh(geometry,group.userData.roadMaterial?.(l.material,l.name)??l.material);mesh.name=l.name;mesh.receiveShadow=true;root.add(mesh);
      }
      const signal=approaches.length?createTrafficSignals(root,{approaches,junctionPlans:traffic.junctionPlans},{initialTime:time}):null;
      if(signal)signals.add(signal);
      return {root,signal};
    },
    dispose(chunk){
      if(!chunk)return;
      if(chunk.signal)signals.delete(chunk.signal);
      group.remove(chunk.root);
      chunk.root.traverse(obj=>{
        if(!obj.isMesh)return;
        obj.geometry.dispose();if(!shared.has(obj.material.userData.baseRoad??obj.material))obj.material.dispose();
        if(obj.isInstancedMesh)obj.dispose();
      });
    }
  });
  return {update:stream.update,pump:stream.pump,get remaining(){return stream.remaining;},get size(){return stream.size;},get targetSize(){return stream.targetSize;},
    tick(dt){if(dt>0){time+=dt;for(const s of signals)s.update(dt);}},
    dispose(){stream.clear();scene.remove(group);for(const m of shared)m.dispose();}
  };
}



