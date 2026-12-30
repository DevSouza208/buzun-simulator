import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import {lodLevel,terrainLODIndices} from './lod.js?v=0.0.173';
import { CHUNK_SIZE, createChunkStream, sampleChunk } from './chunks.js?v=0.0.173';

// Grid de 1 m produzido por uma única textura repetível de 8 m.
// Não há caixas individuais nem linhas sobrepostas nos limites dos chunks.
function gridTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#7a9780';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#6e8a74';
  for (let i = 0; i < 256; i += 32) {
    ctx.fillRect(i, 0, 2, 256);
    ctx.fillRect(0, i, 256, 2);
  }
  ctx.fillStyle = '#617c6d';
  ctx.fillRect(0, 0, 3, 256);
  ctx.fillRect(0, 0, 256, 3);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(CHUNK_SIZE / 8, CHUNK_SIZE / 8);
  texture.anisotropy = 4;
  return texture;
}

export function createTerrain(scene, heightAt = () => 0, {colorAt=null,waterLevel=null,surface=null}={}) {
  const group = new THREE.Group();
  group.name = 'terrain-chunks';
  scene.add(group);
  const texture = colorAt ? null : gridTexture();
  const material = surface??new THREE.MeshLambertMaterial(colorAt ? {vertexColors:true} : {map:texture});
  const vertexColor=new THREE.Color();
  const flatGeometry = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE).rotateX(-Math.PI / 2);

  function applyLOD(geometry,data,level){
    // Reuse the full-size GPU index buffer; replacing BufferAttributes
    // on every transition would leak old buffers until unloading.
    const indices=terrainLODIndices(data.heights,level,waterLevel);
    geometry.index.array.set(indices);
    geometry.index.needsUpdate=true;
    geometry.setDrawRange(0,indices.length);
  }
  const stream = createChunkStream({
    deferred:true,variant:lodLevel,
    refresh(chunk,level){
      if(chunk.mesh.geometry!==flatGeometry)applyLOD(chunk.mesh.geometry,chunk.data,level);
    },
    create(cx, cz,_data,level=0) {
      const data = sampleChunk(cx, cz, heightAt);
      // No opaque water-covered geometry needs to be rendered.
      if(waterLevel!==null && data.heights.every(y=>y<waterLevel))return null;
      // Terrenos planos têm apenas dois triângulos; quando houver relevo,
      // haverá um vértice por metro, usando exatamente a mesma grade lógica.
      let useFlat = data.flat && !colorAt;
      if (useFlat) {
        const level = data.heights[0];
        for (let i=0; i<=CHUNK_SIZE && useFlat; i++) {
          const x=data.originX+i, z=data.originZ+i;
          useFlat = Math.abs(heightAt(x,data.originZ-1)-level)<1e-6 &&
            Math.abs(heightAt(x,data.originZ+CHUNK_SIZE+1)-level)<1e-6 &&
            Math.abs(heightAt(data.originX-1,z)-level)<1e-6 &&
            Math.abs(heightAt(data.originX+CHUNK_SIZE+1,z)-level)<1e-6;
        }
      }
      const geometry = useFlat ? flatGeometry :
        new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SIZE, CHUNK_SIZE).rotateX(-Math.PI / 2);
      if (!useFlat) {
        const positions = geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++) positions.setY(i, data.heights[i]);
        positions.needsUpdate = true;
        if(colorAt){
          const colors=new Float32Array(positions.count*3);
          for(let z=0;z<=CHUNK_SIZE;z++)for(let x=0;x<=CHUNK_SIZE;x++){
            const i=z*(CHUNK_SIZE+1)+x;
            const rgb=colorAt(data.originX+x,data.originZ+z,data.heights[i]);
            vertexColor.setRGB(...rgb,THREE.SRGBColorSpace);
            colors[i*3]=vertexColor.r;colors[i*3+1]=vertexColor.g;colors[i*3+2]=vertexColor.b;
          }
          geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
        }
        // A mesma derivada global em ambos os lados da fronteira evita
        // costuras de iluminação mesmo quando o relevo muda entre chunks.
        const normals = geometry.getAttribute('normal');
        for (let z = 0; z <= CHUNK_SIZE; z++) {
          for (let x = 0; x <= CHUNK_SIZE; x++) {
            const wx = data.originX+x, wz = data.originZ+z;
            // Reuse the sampled grid; only the one-cell halo needs new queries.
            const stride=CHUNK_SIZE+1,i=z*stride+x;
            const east=x<CHUNK_SIZE?data.heights[i+1]:Math.fround(heightAt(wx+1,wz));
            const west=x>0?data.heights[i-1]:Math.fround(heightAt(wx-1,wz));
            const south=z<CHUNK_SIZE?data.heights[i+stride]:Math.fround(heightAt(wx,wz+1));
            const north=z>0?data.heights[i-stride]:Math.fround(heightAt(wx,wz-1));
            const dx=(east-west)/2,dz=(south-north)/2;
            const len = Math.hypot(dx,1,dz);
            normals.setXYZ(z*(CHUNK_SIZE+1)+x,-dx/len,1/len,-dz/len);
          }
        }
        normals.needsUpdate = true;
        if(level!==0)applyLOD(geometry,data,level);
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = 'chunk:' + cx + ',' + cz;
      mesh.position.set(data.originX + CHUNK_SIZE / 2, useFlat ? data.heights[0] : 0, data.originZ + CHUNK_SIZE / 2);
      mesh.updateMatrix();mesh.matrixAutoUpdate=false;
      mesh.receiveShadow = true;
      group.add(mesh);
      return { mesh, data };
    },
    dispose(chunk) {
      if(!chunk)return;
      group.remove(chunk.mesh);
      if (chunk.mesh.geometry !== flatGeometry) chunk.mesh.geometry.dispose();
    },
  });
  return {
    invalidate:stream.invalidate,update: stream.update,pump:stream.pump,
    get lodCounts(){return stream.lodCounts;},
    get size() { return stream.size; },
    get remaining(){return stream.remaining;},
    get targetSize(){return stream.targetSize;},
    dispose() {
      stream.clear();
      scene.remove(group);
      flatGeometry.dispose();
      material.dispose();
      texture?.dispose();
    },
  };
}



