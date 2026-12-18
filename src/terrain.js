import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { CHUNK_SIZE, createChunkStream, sampleChunk } from './chunks.js';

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

export function createTerrain(scene, heightAt = () => 0) {
  const group = new THREE.Group();
  group.name = 'terrain-chunks';
  scene.add(group);
  const texture = gridTexture();
  const material = new THREE.MeshLambertMaterial({ map: texture });
  const flatGeometry = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE).rotateX(-Math.PI / 2);

  const stream = createChunkStream({
    create(cx, cz) {
      const data = sampleChunk(cx, cz, heightAt);
      // Terrenos planos têm apenas dois triângulos; quando houver relevo,
      // haverá um vértice por metro, usando exatamente a mesma grade lógica.
      const geometry = data.flat ? flatGeometry :
        new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SIZE, CHUNK_SIZE).rotateX(-Math.PI / 2);
      if (!data.flat) {
        const positions = geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++) positions.setY(i, data.heights[i]);
        positions.needsUpdate = true;
        geometry.computeVertexNormals();
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = 'chunk:' + cx + ',' + cz;
      mesh.position.set(data.originX + CHUNK_SIZE / 2, data.flat ? data.heights[0] : 0, data.originZ + CHUNK_SIZE / 2);
      mesh.receiveShadow = true;
      group.add(mesh);
      return { mesh, data };
    },
    dispose(chunk) {
      group.remove(chunk.mesh);
      if (chunk.mesh.geometry !== flatGeometry) chunk.mesh.geometry.dispose();
    },
  });
  return {
    update: stream.update,
    get size() { return stream.size; },
    dispose() {
      stream.clear();
      scene.remove(group);
      flatGeometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
