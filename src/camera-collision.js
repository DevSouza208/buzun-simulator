// A câmera não depende da malha visível: o índice de sólidos continua
// disponível mesmo quando LOD, frustum ou streaming retiram a fachada.
import {CHUNK_SIZE,chunkKey} from './chunks.js?v=0.0.188';
import {rectangle} from './city-layout.js?v=0.0.188';

// Segmento contra prisma convexo expandido pelo raio da câmera.
// O plano lateral é normalizado para a folga ser expressa em metros.
export function prismEntry(a,b,polygon,minY,maxY,radius=0){
  let lo=0,hi=1,area=0;
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  function clip(v,d){
    if(Math.abs(d)<1e-9)return v>=0;
    const t=-v/d;
    if(d>0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
    return lo<=hi;
  }
  if(!clip(a.y-minY+radius,dy)||!clip(maxY+radius-a.y,-dy))return Infinity;
  for(let i=0;i<polygon.length;i++){
    const p=polygon[i],q=polygon[(i+1)%polygon.length];
    area+=p.x*q.z-q.x*p.z;
  }
  const sign=area>=0?1:-1;
  for(let i=0;i<polygon.length;i++){
    const p=polygon[i],q=polygon[(i+1)%polygon.length];
    const u=q.x-p.x,v=q.z-p.z,len=Math.hypot(u,v);
    if(len<1e-8)continue;
    if(!clip(sign*(u*(a.z-p.z)-v*(a.x-p.x))/len+radius,
      sign*(u*dz-v*dx)/len))return Infinity;
  }
  return lo;
}

const cache=new WeakMap();
function volumes(lot,heightAt){
  const prism=(polygon,minY,maxY,margin=0)=>({polygon,minY,maxY,margin});
  if(Number.isFinite(lot.cameraMinY)&&Number.isFinite(lot.cameraMaxY))
    return [prism(lot.polygon,lot.cameraMinY,lot.cameraMaxY)];
  const model=lot.model;
  if(!model){
    const base=Number.isFinite(lot.base)?lot.base:Array.isArray(lot.base)?heightAt(...lot.base):heightAt(lot.x,lot.z);
    const min=base+(lot.y??0);
    return [prism(lot.polygon,min,min+(lot.h??1.1))];
  }
  if(cache.has(lot))return cache.get(lot);
  const base=lot.base,bottom=lot.bottom??base;
  const out=[];
  const rect=(x,z,w,d)=>{
    const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
    return rectangle(lot.x+c*x+s*z,lot.z-s*x+c*z,lot.yaw,w,d);
  };
  if(model.hill||model.suburban){
    // Quintais não são blocos maciços da altura da casa.
    const yard=model.hill?(model.style%4===0?.55:1.55):3.8;
    const bz=model.hill?-yard/2:-1.8,front=lot.depth/2;
    out.push(prism(rect(0,bz,lot.width,lot.depth-yard),base,base+model.height,.12));
    out.push(prism(lot.polygon,bottom,base+.10));
    if(!model.hill||yard>1){
      const top=base+(model.hill?1.85:2);
      out.push(prism(rect(0,front-.10,lot.width,.22),base,top));
      for(const side of [-1,1])
        out.push(prism(rect(side*(lot.width/2-.08),front-yard/2,.20,yard),base,top));
    }
  }else{
    out.push(prism(lot.polygon,bottom,base+model.height,.3));
    if(model.modular&&model.category==='commercial'&&!model.landmark&& !model.footprint)
      out.push(prism(rect(0,lot.depth/2+.55,lot.width,1.2),base+2.4,base+4));
  }
  cache.set(lot,out);
  return out;
}

function terrainEntry(a,b,heightAt,radius,limit){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  const clear=t=>a.y+dy*t>=heightAt(a.x+dx*t,a.z+dz*t)+radius+.12;
  if(!clear(0))return 0;
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)*limit/.8));
  for(let i=1;i<=steps;i++){
    const t=limit*i/steps;
    if(clear(t))continue;
    let lo=limit*(i-1)/steps,hi=t;
    for(let j=0;j<6;j++){
      const m=(lo+hi)/2;
      if(clear(m))lo=m;else hi=m;
    }
    return lo;
  }
  return limit;
}

export function cameraArmLimit(a,b,index,heightAt,radius=.28){
  const pad=radius+1.8;
  const minX=Math.min(a.x,b.x)-pad,maxX=Math.max(a.x,b.x)+pad;
  const minZ=Math.min(a.z,b.z)-pad,maxZ=Math.max(a.z,b.z)+pad;
  const seen=new Set();
  let limit=1;
  for(let cz=Math.floor(minZ/CHUNK_SIZE);cz<=Math.floor(maxZ/CHUNK_SIZE);cz++)
    for(let cx=Math.floor(minX/CHUNK_SIZE);cx<=Math.floor(maxX/CHUNK_SIZE);cx++)
      for(const lot of index?.collisionChunks.get(chunkKey(cx,cz))??[]){
        if(seen.has(lot))continue;
        seen.add(lot);
        const bounds=lot.bounds;
        if(bounds.maxX<minX||bounds.minX>maxX||bounds.maxZ<minZ||bounds.minZ>maxZ)continue;
        for(const v of volumes(lot,heightAt))
          limit=Math.min(limit,prismEntry(a,b,v.polygon,v.minY,v.maxY,radius+v.margin));
      }
  limit=terrainEntry(a,b,heightAt,radius,limit);
  const len=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  return limit<1?Math.max(0,limit-.025/Math.max(.025,len)):1;
}

// Encurtamento imediato; extensão exponencial, independente do FPS.
// Nunca interpola posições no mundo através das paredes.
export function resolveCameraArm(rig,a,b,index,heightAt,dt,reset=false,radius=.28){
  const limit=cameraArmLimit(a,b,index,heightAt,radius);
  if(reset||!Number.isFinite(rig.fraction)||limit<rig.fraction)rig.fraction=limit;
  else rig.fraction+=(limit-rig.fraction)*(1-Math.exp(-7*Math.max(0,Math.min(dt,.1))));
  const t=rig.fraction;
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,fraction:t};
}
