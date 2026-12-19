import {chunkKey,CHUNK_SIZE as N} from './chunks.js?v=0.0.38';
import {rearWalkways} from './official-landscape.js?v=0.0.38';
import {intersectConvex,subtractConvex,pointInConvex} from './road-surface.js?v=0.0.38';
import {rectangle} from './city-layout.js?v=0.0.38';
import {alleyHeight,projection} from './paving.js?v=0.0.38';
import {CURB} from './curbs.js?v=0.0.38';
import {isOfficialPaved,PAVEMENT_LIFT} from './official-roads.js?v=0.0.38';

// Provide only the local footprints and heights to the road worker.
// Keep door and path data out of the global street/lot collision index.
export function attachWalks(network,index,terrain){
  network.hasWalks=key=>index.accessChunks.has(key)||index.paving.has(key);
  network.walkLayer=(cx,cz,streets,walks,deck)=>{
    const key=chunkKey(cx,cz),x0=cx*N,z0=cz*N;
    const brush=index.erasers.get(key)??[],manual=index.paving.get(key)??[];
    const lots=index.accessChunks.get(key)??[];
    if(!lots.length&&!manual.length&&!brush.length)return {sidewalk:streets};
    const box=rectangle(x0+N/2,z0+N/2,0,N,N);
    const auto=[...streets],extra=[],ramps=[];
    function add(polygon,generated=true){
      const clipped=intersectConvex(polygon,box);
      if(!clipped.length)return;
      const e={polygon:clipped,roadId:'walk'};
      extra.push(e);
      if(generated)auto.push(e);
    }
    for(const lot of new Set(lots)){
      for(const strip of rearWalkways(lot,index,network,terrain,true))add(strip.polygons[0]);
      for(const link of index.accessFor(lot)){
        for(const tri of link.triangles){
          const before=extra.length;
          add(tri);
          if(link.destination&&extra.length>before)ramps.push(tri);
        }
      }
    }
    const sidewalk=brush.length?auto.flatMap(e=>{
      let pieces=[e.polygon];
      for(const b of brush)pieces=pieces.flatMap(p=>subtractConvex(p,b.polygon));
      return pieces.map(polygon=>({polygon,roadId:e.roadId}));
    }):auto;
    for(const part of manual){
      const n=extra.length;
      add(part.polygon,false);
      if(extra.length>n)sidewalk.push(extra[n]);
    }
    if(!extra.length)return {sidewalk};
    const ground=deck.slice(),seen=new Set();
    for(const {polygon} of extra){
      const xs=polygon.map(p=>p.x),zs=polygon.map(p=>p.z);
      for(let z=Math.floor(Math.min(...zs));z<=Math.ceil(Math.max(...zs));z++)
      for(let x=Math.floor(Math.min(...xs));x<=Math.ceil(Math.max(...xs));x++){
        const i=(z-z0)*(N+1)+x-x0;
        if(seen.has(i))continue;
        seen.add(i);
        if(isOfficialPaved(x,z,network))continue;
        ground[i]=terrain(x,z);
        const k=chunkKey(Math.floor(x/N),Math.floor(z/N));
        const paths=index.pathHalo?.get(k)?.filter(p=>projection(p,x,z).distance<=p.width/2+1.42);
        const top=paths?.length?alleyHeight(paths,x,z,terrain):ground[i]+CURB;
        walks[i]=top-CURB-PAVEMENT_LIFT;
      }
    }
    return {sidewalk,ground,ramps};
  };
}

// Query only the triangles of the current metre cell for wheel contacts.
export function walkContacts({positions:p,indices:ids}){
  const cells=new Map();
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3;
    const det=(p[b+2]-p[c+2])*(p[a]-p[c])+(p[c]-p[b])*(p[a+2]-p[c+2]);
    if(Math.abs(det)<1e-9)continue;
    const key=Math.floor((p[a]+p[b]+p[c])/3)+','+Math.floor((p[a+2]+p[b+2]+p[c+2])/3);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(a,b,c,det);
  }
  return (x,z)=>{
    const cell=cells.get(Math.floor(x)+','+Math.floor(z));
    if(!cell)return -Infinity;
    for(let i=0;i<cell.length;i+=4){
      const a=cell[i],b=cell[i+1],c=cell[i+2],det=cell[i+3];
      const u=((p[b+2]-p[c+2])*(x-p[c])+(p[c]-p[b])*(z-p[c+2]))/det;
      const v=((p[c+2]-p[a+2])*(x-p[c])+(p[a]-p[c])*(z-p[c+2]))/det;
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)return u*p[a+1]+v*p[b+1]+(1-u-v)*p[c+1];
    }
    return -Infinity;
  };
}
