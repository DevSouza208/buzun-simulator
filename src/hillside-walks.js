// Hillside frontage: a level landing at each house, independent of the
// continuous street-side curb. Geometry stays in the existing road chunk.
import {chunkKey,CHUNK_SIZE as N} from './chunks.js?v=0.0.186';
import {localToWorld} from './city-access.js?v=0.0.186';
import {rectangle} from './city-layout.js?v=0.0.186';
import {ribbonPolygons,subtractConvex,intersectConvex,pointInConvex} from './road-surface.js?v=0.0.186';

export const HILL_CURB_BAND=.65;
const bounds=p=>({l:Math.min(...p.map(q=>q.x)),r:Math.max(...p.map(q=>q.x)),b:Math.min(...p.map(q=>q.z)),t:Math.max(...p.map(q=>q.z))});
const overlaps=(a,b)=>a.l<b.r&&a.r>b.l&&a.b<b.t&&a.t>b.b;
const distance=(poly,x,z)=>{
  if(pointInConvex(poly,x,z))return 0;
  let best=Infinity;
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],dx=b.x-a.x,dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
    best=Math.min(best,Math.hypot(x-a.x-t*dx,z-a.z-t*dz));
  }
  return best;
};

export function hillsideWalks(network,index){
  const cache=new Map();
  function nearby(key){
    if(cache.has(key))return cache.get(key);
    const [cx,cz]=key.split(',').map(Number);
    const lots=[...new Set(index.accessChunks.get(key)??[])].filter(l=>(l.model?.hill||l.roadId?.startsWith("phase2-jardim-")||l.model?.avenueFrontage)&&!l.manual);
    const result=[];
    if(lots.length){
      const roads=new Set(),blocked=new Set(),neighbors=new Set();
      for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
        const k=chunkKey(i,j);
        for(const seg of network.segments.get(k)??[])roads.add(seg);
        for(const e of network.asphalt.get(k)??[])blocked.add(e);
        for(const l of index.accessChunks.get(k)??[])neighbors.add(l);
      }
      const masks=[...blocked].map(e=>e.polygon);
      for(const {a,b,road} of roads){
        const r=road.width/2+(road.hill?HILL_CURB_BAND:Math.max(HILL_CURB_BAND,road.sidewalk-1.05));
        for(const e of ribbonPolygons([a,b],-r,r,road.id))masks.push(e.polygon);
      }
      const roadMasks=masks.map(p=>({p,b:bounds(p)}));
      const lotMasks=[...neighbors].map(l=>({l,p:l.polygon,b:bounds(l.polygon)}));
      // Include all nearby candidates, in a stable order, so adjacent chunks
      // agree about the owner even where curved frontages meet.
      const candidates=[...neighbors].filter(l=>(l.model?.hill||l.roadId?.startsWith("phase2-jardim-")||l.model?.avenueFrontage)&&!l.manual).sort((a,b)=>a.id.localeCompare(b.id));
      const region={l:cx*N-2,r:(cx+1)*N+2,b:cz*N-2,t:(cz+1)*N+2};
      for(const lot of candidates)for(const side of lot.model.throughHouse?[1,-1]:[1]){
        const center=localToWorld(lot,lot.model.frontSpan?(lot.model.frontSpan[0]+lot.model.frontSpan[1])/2:0,side*(lot.depth/2+.79));
        const polygon=rectangle(center.x,center.z,lot.yaw,(lot.model.frontSpan?lot.model.frontSpan[1]-lot.model.frontSpan[0]:lot.width)-.025,1.66);
        const b=bounds(polygon);
        if(!overlaps(b,region))continue;
        let parts=[polygon];
        for(const mask of [...roadMasks,...lotMasks.filter(m=>m.l!==lot),...result.map(m=>({p:m.polygon,b:m.bounds}))]){
          if(!overlaps(b,mask.b))continue;
          parts=parts.flatMap(p=>subtractConvex(p,mask.p));
          if(!parts.length)break;
        }
        for(const p of parts)result.push({polygon:p,roadId:'hill-landing',level:lot.base+.015-(side<0?lot.model.splitLevel:0),bounds:bounds(p),lotId:lot.id});
      }
    }
    if(cache.size>=256)cache.delete(cache.keys().next().value);
    cache.set(key,result);
    return result;
  }
  return {
    clear:()=>cache.clear(),
    forChunk(cx,cz,erasers=[]){
      const box=rectangle(cx*N+N/2,cz*N+N/2,0,N,N),out=[];
      for(const entry of nearby(chunkKey(cx,cz))){
        let parts=[intersectConvex(entry.polygon,box)].filter(p=>p.length);
        for(const e of erasers)parts=parts.flatMap(p=>subtractConvex(p,e.polygon));
        for(const polygon of parts)out.push({...entry,polygon});
      }
      return out;
    },
    // A metre-grid triangle can reach 1.42m beyond the landing. Keep its
    // supporting soil below the paving, not protruding through the steps.
    bed(x,z,key,base){
      let h=base;
      for(const p of nearby(key)){
        const b=p.bounds;
        if(x<b.l-1.42||x>b.r+1.42||z<b.b-1.42||z>b.t+1.42)continue;
        if(index.erasers?.get(key)?.some(e=>pointInConvex(e.polygon,x,z)))continue;
        if(distance(p.polygon,x,z)<=1.415)h=Math.min(h,p.level-.075);
      }
      return h;
    }
  };
}

