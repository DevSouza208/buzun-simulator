// A unidade lógica do mundo é a célula de 1 × 1 m.
// O chunk agrupa 32 × 32 células e 33 × 33 vértices compartilháveis.
export const CELL_SIZE = 1;
export const CHUNK_SIZE = 32;
export const MIN_RENDER_DISTANCE = 2;
export const MAX_RENDER_DISTANCE = 8;
export const DEFAULT_RENDER_DISTANCE = 5;

export function normalizeRenderDistance(value) {
  if (value == null || String(value).trim() === '') return DEFAULT_RENDER_DISTANCE;
  const numeric = Number(value);
  return Number.isFinite(numeric)
    ? Math.max(MIN_RENDER_DISTANCE, Math.min(MAX_RENDER_DISTANCE, Math.round(numeric)))
    : DEFAULT_RENDER_DISTANCE;
}

export function chunkAt(x, z) {
  return { x: Math.floor(x / CHUNK_SIZE), z: Math.floor(z / CHUNK_SIZE) };
}
export function cellAt(x, z) {
  return { x: Math.floor(x / CELL_SIZE), z: Math.floor(z / CELL_SIZE) };
}
export function chunkKey(x, z) {
  return x + ',' + z;
}
export function chunkCount(distance) {
  return (normalizeRenderDistance(distance) * 2 + 1) ** 2;
}

export function sampleChunk(cx, cz, heightAt = () => 0) {
  const heights = new Float32Array((CHUNK_SIZE + 1) ** 2);
  const originX = cx * CHUNK_SIZE;
  const originZ = cz * CHUNK_SIZE;
  let flat = true;
  for (let z = 0; z <= CHUNK_SIZE; z++) {
    for (let x = 0; x <= CHUNK_SIZE; x++) {
      const i = z * (CHUNK_SIZE + 1) + x;
      heights[i] = heightAt(originX + x, originZ + z);
      if (heights[i] !== heights[0]) flat = false;
    }
  }
  return { x: cx, z: cz, originX, originZ, heights, flat };
}

// Coordenadas de chunk, não coordenadas globais. Ordens mais próximas primeiro.
export function chunksAround(cx, cz, distance) {
  const radius = normalizeRenderDistance(distance);
  const result = [];
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      result.push({ x: cx + dx, z: cz + dz, offset: dx * dx + dz * dz });
    }
  }
  return result.sort((a, b) => a.offset - b.offset);
}

// O streaming não conhece renderização, física ou modelo. Mantém somente
// chunks dentro da janela ativa e reutiliza aqueles que continuam visíveis.
export function createChunkStream({ create, dispose }) {
  const active = new Map();
  let previous = null;
  function update(x, z, distance) {
    const center = chunkAt(x, z);
    const radius = normalizeRenderDistance(distance);
    const signature = chunkKey(center.x, center.z) + ':' + radius;
    if (previous === signature) return false;
    const desired = chunksAround(center.x, center.z, radius);
    const wanted = new Set(desired.map(p => chunkKey(p.x, p.z)));
    for (const [key, chunk] of active) {
      if (!wanted.has(key)) {
        dispose(chunk);
        active.delete(key);
      }
    }
    for (const point of desired) {
      const key = chunkKey(point.x, point.z);
      if (!active.has(key)) active.set(key, create(point.x, point.z));
    }
    previous = signature;
    return true;
  }
  function clear() {
    for (const chunk of active.values()) dispose(chunk);
    active.clear();
    previous = null;
  }
  return { update, clear, get size() { return active.size; } };
}
