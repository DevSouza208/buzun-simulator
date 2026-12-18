import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK_SIZE, CELL_SIZE, chunkAt, cellAt, sampleChunk, createChunkStream, chunkCount, normalizeRenderDistance } from '../src/chunks.js';
import { loadRenderDistance, saveRenderDistance, VIDEO_STORAGE_KEY } from '../src/settings.js';

test('células de um metro e chunks de 32 metros, inclusive coordenadas negativas', () => {
  assert.equal(CELL_SIZE, 1);
  assert.equal(CHUNK_SIZE, 32);
  assert.deepEqual(cellAt(-0.01, 31.9), { x: -1, z: 31 });
  assert.deepEqual(chunkAt(-0.01, 31.9), { x: -1, z: 0 });
  assert.deepEqual(chunkAt(32, -32), { x: 1, z: -1 });
  assert.deepEqual(chunkAt(-32.1, 64), { x: -2, z: 2 });
});
test('heightfield amostra 33 × 33 vértices; fronteiras adjacentes são iguais', () => {
  const height = (x, z) => x / 4 + Math.sin(z);
  const a = sampleChunk(-1, 0, height);
  const b = sampleChunk(0, 0, height);
  const c = sampleChunk(-1, 1, height);
  assert.equal(a.heights.length, 33 ** 2);
  assert.equal(a.flat, false);
  for (let i = 0; i < 33; i++) {
    assert.equal(a.heights[33 * i + 32], b.heights[33 * i]);
    assert.equal(a.heights[33 * 32 + i], c.heights[i]);
  }
  assert.equal(sampleChunk(0, 0).flat, true);
});
test('janela ativa conserva chunks existentes e recicla apenas a coluna de fronteira', () => {
  const created = [], disposed = [];
  const stream = createChunkStream({
    create(x, z) { const key = x + ',' + z; created.push(key); return key; },
    dispose(key) { disposed.push(key); },
  });
  assert.equal(stream.update(0, 0, 2), true);
  assert.equal(stream.size, 25);
  assert.equal(created[0], '0,0');
  assert.equal(stream.update(31.9, 31.9, 2), false);
  assert.equal(created.length, 25);
  stream.update(32, 31.9, 2);
  assert.equal(stream.size, 25);
  assert.equal(created.length, 30);
  assert.equal(disposed.length, 5);
  assert.ok(disposed.every(k => k.startsWith('-2,')));
});
test('mudança de distância aumenta e diminui a janela imediatamente', () => {
  const disposed = [];
  const stream = createChunkStream({ create: (x, z) => [x, z], dispose: v => disposed.push(v) });
  stream.update(0, 0, 5);
  assert.equal(stream.size, 121);
  stream.update(0, 0, 8);
  assert.equal(stream.size, 289);
  stream.update(0, 0, 2);
  assert.equal(stream.size, 25);
  assert.equal(disposed.length, 264);
  stream.clear();
  assert.equal(stream.size, 0);
  assert.equal(disposed.length, 289);
});
test('teleporte descarrega a região anterior completamente, sem crescer sem limite', () => {
  let disposed = 0;
  const stream = createChunkStream({ create: (x, z) => [x, z], dispose: () => disposed++ });
  stream.update(0, 0, 5);
  stream.update(-10000, 10000, 5);
  assert.equal(stream.size, 121);
  assert.equal(disposed, 121);
});
test('preferência de vídeo é validada, salva e recuperada', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, v) => data.set(key, v) };
  assert.equal(loadRenderDistance(storage), 5);
  assert.equal(saveRenderDistance(storage, 7), 7);
  assert.equal(data.get(VIDEO_STORAGE_KEY), '7');
  assert.equal(loadRenderDistance(storage), 7);
  assert.equal(saveRenderDistance(storage, 99), 8);
  assert.equal(normalizeRenderDistance(-99), 2);
  assert.equal(normalizeRenderDistance('invalid'), 5);
  assert.equal(normalizeRenderDistance(''), 5);
  assert.equal(chunkCount(5), 121);
  const blocked = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  assert.equal(loadRenderDistance(blocked), 5);
  assert.equal(saveRenderDistance(blocked, 4), 4);
});

test('stream diferido descarrega imediatamente e cria somente com avanço da fila',()=>{
  const created=[],disposed=[];
  const stream=createChunkStream({deferred:true,create(x,z){const k=x+','+z;created.push(k);return k;},dispose:k=>disposed.push(k)});
  stream.update(0,0,2);assert.equal(stream.size,0);assert.equal(stream.remaining,25);
  assert.equal(stream.pump(),true);assert.equal(created[0],'0,0');
  while(stream.pump()){}
  assert.equal(stream.size,25);
  stream.update(32,0,2);assert.equal(stream.size,20);assert.equal(stream.remaining,5);
  assert.equal(disposed.length,5);assert.equal(created.length,25);
  stream.update(3200,-3200,2);assert.equal(stream.size,0);assert.equal(disposed.length,25);
  while(stream.pump()){}
  assert.equal(stream.size,25);assert.equal(created[25],'100,-100');
});

test('resultado assíncrono antigo nunca é instalado após teleporte e redução do raio',async()=>{
  let resolve;const created=[];
  const stream=createChunkStream({deferred:true,prepare(x,z){return new Promise(r=>{resolve=r;});},create(x,z,data){created.push([x,z,data]);return data;},dispose(){}});
  stream.update(0,0,5);stream.pump();assert.equal(stream.busy,true);
  stream.update(3200,3200,2);assert.equal(stream.size,0);assert.equal(stream.targetSize,25);
  resolve('stale');await Promise.resolve();assert.equal(stream.busy,false);
  stream.pump();resolve('new');await Promise.resolve();stream.pump();
  assert.deepEqual(created,[[100,100,'new']]);assert.equal(stream.size,1);
});

test('fila respeita distâncias e orçamento de trabalho compartilhado',async()=>{
  const {pumpChunkStreams}=await import('../src/chunks.js');
  let time=0,first=0,second=0;
  const a={pump(){first++;time+=2;return true;}},b={pump(){second++;time+=2;return true;}};
  assert.equal(pumpChunkStreams([a,b],3,()=>time),2);assert.equal(first,1);assert.equal(second,1);
  assert.equal(pumpChunkStreams([a,b],1000,()=>time,4),4);
});
