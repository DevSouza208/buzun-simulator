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

// A janela de segurança é omnidirecional: câmera livre, curvas e marcha ré
// nunca dependem do cone. O corredor adicional é só antecipação de streaming.
export function streamPlan(cx,cz,distance,heading=null,speed=0){
  const radius=normalizeRenderDistance(distance),queue=chunksAround(cx,cz,radius);
  const sector=Number.isFinite(heading)?Math.round(heading*8/Math.PI):null;
  // Speed is actual world m/s, not the dashboard's arcade speed.
  const lead=sector===null||!Number.isFinite(speed)||speed<1.5?0:
    Math.min(5,Math.max(1,Math.ceil(speed*2.5/CHUNK_SIZE)));
  if(!lead)return {queue,sector:null,lead};
  const fx=Math.sin(sector*Math.PI/8),fz=-Math.cos(sector*Math.PI/8);
  const width=Math.min(3,1.5+lead*.3);
  // Keep the extra corridor bounded even at maximum speed. On diagonals
  // the projected edge of the square is farther from its centre.
  for(let dx=-radius-lead;dx<=radius+lead;dx++)for(let dz=-radius-lead;dz<=radius+lead;dz++){
    if(Math.max(Math.abs(dx),Math.abs(dz))<=radius)continue;
    const ahead=dx*fx+dz*fz,lateral=Math.abs(dx*fz-dz*fx);
    if(ahead<=0||lateral>width)continue;
    queue.push({x:cx+dx,z:cz+dz,offset:dx*dx+dz*dz,prefetch:true});
  }
  // The immediate 3x3 wins, then the travel path wins over equally
  // distant rear/side chunks. Extra chunks may beat the rear fringe,
  // but never the inner 360-degree safety region.
  for(const p of queue){
    const dx=p.x-cx,dz=p.z-cz,ahead=dx*fx+dz*fz,lateral=Math.abs(dx*fz-dz*fx);
    if(Math.max(Math.abs(dx),Math.abs(dz))<=1)continue;
    p.offset=3+Math.max(0,Math.abs(ahead)-Math.max(0,ahead)*.62)**2+lateral*lateral*1.2;
    if(p.prefetch)p.offset=Math.max((radius-1)**2+3,p.offset);
  }
  queue.sort((a,b)=>a.offset-b.offset);
  return {queue,sector,lead};
}

// Validate transforms before they reach an instance buffer. One NaN
// poisons the bounding sphere of an InstancedMesh, hiding its entire batch.
export function finiteInstanceTransform(position,scale,yaw=0,pitch=0,roll=0){
  if(!position.every(Number.isFinite)||!scale.every(Number.isFinite))return null;
  return {position,scale,yaw:Number.isFinite(yaw)?yaw:0,
    pitch:Number.isFinite(pitch)?pitch:0,roll:Number.isFinite(roll)?roll:0};
}

// The stream owns residency; Three.js decides visibility for each camera.
export function createChunkStream({create,dispose,deferred=false,prepare=null,variant=null,refresh=null}) {
  const active=new Map(),levels=new Map();
  let focusX=0,focusZ=0;
  let wanted=new Map(),signature=null,inFlight=null,ready=null,epoch=0;
  let queue=[],cursor=0;
  function update(x,z,distance,heading=null,speed=0){
    focusX=x;focusZ=z;
    const center=chunkAt(x,z),radius=normalizeRenderDistance(distance);
    const sector=Number.isFinite(heading)&&Number.isFinite(speed)&&speed>=1.5?Math.round(heading*8/Math.PI):null;
    const lead=sector===null?0:Math.min(5,Math.max(1,Math.ceil(speed*2.5/CHUNK_SIZE)));
    const next=chunkKey(center.x,center.z)+':'+radius+':'+sector+':'+lead;
    if(signature===next)return false;
    signature=next;
    queue=streamPlan(center.x,center.z,radius,heading,speed).queue;
    cursor=0;
    wanted=new Map(queue.map(p=>[chunkKey(p.x,p.z),p]));
    // Remove GPU objects immediately, including when the radius shrinks or
    // the player teleports. Unfinished work never installs outside the window.
    for(const [key,chunk] of active)if(!wanted.has(key)){
      dispose(chunk);active.delete(key);levels.delete(key);
    }
    if(ready&&!wanted.has(ready.key))ready=null;
    if(!deferred)while(pump()){}
    return true;
  }
  function install(key,p,data){
    const level=variant?.(p.x,p.z,focusX,focusZ,null)??0;
    active.set(key,create(p.x,p.z,data,level));levels.set(key,level);
  }
  function swap(upgrade){
    if(!variant)return false;
    let selected=null;
    for(const [key,chunk] of active){
      if(!chunk)continue;
      const p=wanted.get(key),old=levels.get(key),level=variant(p.x,p.z,focusX,focusZ,old);
      if(upgrade?level>=old:level<=old)continue;
      const d=Math.hypot((p.x+.5)*CHUNK_SIZE-focusX,(p.z+.5)*CHUNK_SIZE-focusZ);
      if(!selected||(upgrade?d<selected.d:d>selected.d))selected={key,p,chunk,level,d};
    }
    if(!selected)return false;
    const {key,p,chunk,level}=selected;
    if(refresh)refresh(chunk,level);
    else{
      // Install the replacement before disposing the previous LOD. Never
      // leave a visible chunk empty while waiting for an upgrade.
      const next=create(p.x,p.z,undefined,level);
      active.set(key,next);dispose(chunk);
    }
    levels.set(key,level);return true;
  }
  function pump(){
    if(swap(true))return true;
    if(ready){
      const item=ready;ready=null;
      if(wanted.has(item.key)&&!active.has(item.key)){
        install(item.key,item,item.data);
        return true;
      }
    }
    if(inFlight)return false;
    while(cursor<queue.length){
      const p=queue[cursor++],key=chunkKey(p.x,p.z);
      if(active.has(key))continue;
      const result=prepare?.(p.x,p.z);
      if(result&&typeof result.then==='function'){
        const task={key,...p,epoch};inFlight=task;
        Promise.resolve(result).then(data=>finish(task,data),error=>{
          console.warn('Buzun: chunk assíncrono indisponível; usando fallback.',error);
          finish(task,undefined);
        });
      }else install(key,p,result);
      return true;
    }
    return swap(false);
  }
  function finish(task,data){
    if(inFlight!==task)return;
    inFlight=null;
    if(task.epoch===epoch&&wanted.has(task.key))ready={...task,data};
  }
  function clear(){
    epoch++;inFlight=null;ready=null;
    for(const chunk of active.values())dispose(chunk);
    active.clear();levels.clear();wanted.clear();queue=[];cursor=0;signature=null;
  }
  function invalidate(x,z,radius){
    if(inFlight)epoch++;
    ready=null;cursor=0;
    for(const [key,p] of wanted){
      if(!active.has(key)||Math.abs((p.x+.5)*CHUNK_SIZE-x)>radius+CHUNK_SIZE/2||Math.abs((p.z+.5)*CHUNK_SIZE-z)>radius+CHUNK_SIZE/2)continue;
      dispose(active.get(key));active.delete(key);levels.delete(key);
    }
  }
  return {update,pump,clear,invalidate,get size(){return active.size;},
    get targetSize(){return wanted.size;},get remaining(){return wanted.size-active.size;},
    get lodCounts(){const counts=[0,0,0];for(const [key,level] of levels)if(active.get(key))counts[level]++;return counts;},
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

