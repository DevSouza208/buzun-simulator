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
export function createChunkStream({create,dispose,deferred=false,prepare=null}) {
  const active=new Map();
  let wanted=new Map(),signature=null,inFlight=null,ready=null,epoch=0;
  function update(x,z,distance){
    const center=chunkAt(x,z),radius=normalizeRenderDistance(distance);
    const next=chunkKey(center.x,center.z)+':'+radius;
    if(signature===next)return false;
    signature=next;
    wanted=new Map(chunksAround(center.x,center.z,radius).map(p=>[chunkKey(p.x,p.z),p]));
    // Remove GPU objects immediately, including when the radius shrinks or
    // the player teleports. Unfinished work never installs outside the window.
    for(const [key,chunk] of active)if(!wanted.has(key)){
      dispose(chunk);active.delete(key);
    }
    if(ready&&!wanted.has(ready.key))ready=null;
    if(!deferred)while(pump()){}
    return true;
  }
  function pump(){
    if(ready){
      const item=ready;ready=null;
      if(wanted.has(item.key)&&!active.has(item.key)){
        active.set(item.key,create(item.x,item.z,item.data));
        return true;
      }
    }
    if(inFlight)return false;
    for(const [key,p] of wanted){
      if(active.has(key))continue;
      const result=prepare?.(p.x,p.z);
      if(result&&typeof result.then==='function'){
        const task={key,...p,epoch};inFlight=task;
        Promise.resolve(result).then(data=>finish(task,data),error=>{
          console.warn('Buzun: chunk assíncrono indisponível; usando fallback.',error);
          finish(task,undefined);
        });
      }else active.set(key,create(p.x,p.z,result));
      return true;
    }
    return false;
  }
  function finish(task,data){
    if(inFlight!==task)return;
    inFlight=null;
    if(task.epoch===epoch&&wanted.has(task.key))ready={...task,data};
  }
  function clear(){
    epoch++;inFlight=null;ready=null;
    for(const chunk of active.values())dispose(chunk);
    active.clear();wanted.clear();signature=null;
  }
  function invalidate(x,z,radius){
    if(inFlight)epoch++;
    ready=null;
    for(const [key,p] of wanted){
      if(!active.has(key)||Math.abs((p.x+.5)*CHUNK_SIZE-x)>radius+CHUNK_SIZE/2||Math.abs((p.z+.5)*CHUNK_SIZE-z)>radius+CHUNK_SIZE/2)continue;
      dispose(active.get(key));active.delete(key);
    }
  }
  return {update,pump,clear,invalidate,get size(){return active.size;},
    get targetSize(){return wanted.size;},get remaining(){return wanted.size-active.size;},
    get busy(){return !!inFlight;},get rendered(){return [...active.values()].filter(Boolean).length;}};
}

// Shared frame budget, rather than one synchronous batch per subsystem.
// At least one job can progress; long geometry jobs live in a Worker.
export function pumpChunkStreams(streams,budgetMs=3,now=()=>performance.now(),maxJobs=16){
  const start=now();let jobs=0,progress=true;
  while(progress&&jobs<maxJobs){
    progress=false;
    for(const stream of streams){
      if(jobs>=maxJobs||(jobs>0&&now()-start>=budgetMs))return jobs;
      if(stream?.pump()){jobs++;progress=true;}
    }
  }
  return jobs;
}
