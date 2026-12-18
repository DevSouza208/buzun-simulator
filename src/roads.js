import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { ROADS, ROAD_FOOTPRINT, ROAD_LIFT, terrainHeight, roadFootprints, roadMarkingFootprints } from './world.js?v=0.0.18';
import { SIDEWALK_WIDTH } from './city-layout.js?v=0.0.18';
import { createTrafficLayout } from './traffic.js?v=0.0.18';
import { indexFootprints, surfaceTiles, meshFromTiles } from './road-surface.js?v=0.0.18';

export function createRoads(scene,traffic=createTrafficLayout()){
  const group=new THREE.Group();
  group.name='vector-road-network';
  // Malhas estáticas agrupadas por material. Todas usam o recorte
  // exato nos triângulos da altura do terreno, inclusive as pinturas.
  function add(name,index,color,lift,exclude=null){
    const {positions,indices}=meshFromTiles(surfaceTiles(index,exclude),terrainHeight,lift);
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material=new THREE.MeshLambertMaterial({color,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name;mesh.receiveShadow=true;group.add(mesh);
  }
  // A área pavimentada alargada perde a união do asfalto: calçada
  // contínua nas curvas e esquinas, sem nenhuma pintura sobre a rua.
  const sidewalk=indexFootprints(roadFootprints(ROADS,SIDEWALK_WIDTH)
    .map(entry=>({...entry,roadId:'sidewalk'})));
  add('sidewalks',sidewalk,'#b8b9ae',ROAD_LIFT+.016,ROAD_FOOTPRINT);
  add('asphalt',ROAD_FOOTPRINT,'#424a4b',ROAD_LIFT);
  const {edges,centers}=roadMarkingFootprints();
  // A folga faz as pinturas pararem antes de entrar em outra via.
  const roadExclusions=roadFootprints(ROADS,.25);
  const markingExclusion=indexFootprints([...roadExclusions,...traffic.masks]);
  add('edges',indexFootprints(edges),'#f1f0df',ROAD_LIFT+.012,markingExclusion);
  add('lane-markings',indexFootprints(centers),'#e0b953',ROAD_LIFT+.012,markingExclusion);
  add('crosswalks-and-stop-lines',indexFootprints([...traffic.crosswalks,...traffic.stopLines]),'#f1f0df',ROAD_LIFT+.012,indexFootprints(roadExclusions));
  scene.add(group);
  return group;
}
