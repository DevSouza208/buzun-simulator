import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { ROAD, ROAD_LIFT, terrainHeight, roadLength, sampleRoadRange } from './world.js?v=0.0.9';

// Malha em fita: extrudimos a seção transversal sobre cada reta/arco,
// em coordenadas de mundo. As marcações usam exatamente a mesma trajetória.
// Subdividir também a largura permite acompanhar o terreno de 1 m nas curvas.
function ribbon(road, bands, ranges, lift) {
  const positions = [], indices = [];
  for (const [start, end] of ranges) {
    const samples = sampleRoadRange(road, start, end);
    for (const [left, right] of bands) {
      const columns = Math.max(1, Math.ceil((right-left)/.6));
      const offset = positions.length/3;
      for (const p of samples) {
        for (let i = 0; i <= columns; i++) {
          const across = left + (right-left) * i/columns;
          const x = p.x-p.tz*across, z = p.z+p.tx*across;
          positions.push(x, terrainHeight(x,z)+lift, z);
        }
      }
      for (let row = 0; row < samples.length-1; row++) {
        for (let col = 0; col < columns; col++) {
          const a = offset+row*(columns+1)+col;
          const b = a+1, d = a+columns+1, c = d+1;
          indices.push(a,b,c, a,c,d);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createRoads(scene, road = ROAD) {
  const group = new THREE.Group();
  group.name = 'vector-roads';
  const length = roadLength(road), half = road.width/2;
  const all = [[0,length]];
  function add(name, geometry, color, marking = false) {
    const material = new THREE.MeshLambertMaterial({
      color, polygonOffset: true, polygonOffsetFactor: marking ? -2 : -1,
      polygonOffsetUnits: marking ? -2 : -1,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  add('asphalt', ribbon(road,[[-half,half]], all,ROAD_LIFT), '#424a4b');
  const edge = half-.2;
  add('edges', ribbon(road,[[-edge-.065,-edge+.065],[edge-.065,edge+.065]],all,ROAD_LIFT+.012), '#f1f0df',true);
  const dashes = [];
  // Espaçamento ajustado à volta inteira para não haver sobra na emenda.
  const count = Math.max(1, Math.round(length/7));
  const period = length/count;
  for (let i=0; i<count; i++) dashes.push([i*period,i*period+period*.44]);
  add('lane-markings',ribbon(road,[[-.065,.065]],dashes,ROAD_LIFT+.012),'#e0b953',true);
  scene.add(group);
  return group;
}
