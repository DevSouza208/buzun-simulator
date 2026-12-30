import {hillsideWalks} from './hillside-walks.js?v=0.0.187';
import {chunkKey,CHUNK_SIZE as N} from './chunks.js?v=0.0.187';
import {intersectConvex,subtractConvex,polygonArea,pointInConvex} from './road-surface.js?v=0.0.187';
import {localToWorld} from './city-access.js?v=0.0.187';
import {coastDistance} from './official-map.js?v=0.0.187';
import {rectangle} from './city-layout.js?v=0.0.187';
import {alleyHeight,projection} from './paving.js?v=0.0.187';
import {CURB,curbHeight} from './curbs.js?v=0.0.187';
import {isOfficialPaved,PAVEMENT_LIFT,officialRoadBase,cutsAt} from './official-roads.js?v=0.0.187';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const middle=([a,b])=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});

// One footprint from the threshold to the destination, without intermediate
// ramp triangles, perimeter strips or blind paths at unused rear doors.
export function entranceStrip(link){
  if(!link.destination||link.sections.length<2)return null;
  const start=link.sections[0],end=link.sections.at(-1);
  const a=middle(start),b=middle(end),dx=b.x-a.x,dz=b.z-a.z;
  const length=Math.hypot(dx,dz);
  if(length<.05||Math.abs(b.y-a.y)>length*.5)return null;
  // Seat the paving 4 cm under the sill to cover mesh rounding at doors.
  const threshold=start.map(p=>({x:p.x-.04*dx/length,z:p.z-.04*dz/length}));
  const polygon=[...threshold,end[1],end[0]];
  if(polygonArea(polygon)<0)polygon.reverse();
  return {polygon,a,b,dx,dz,length,width:Math.hypot(start[0].x-start[1].x,start[0].z-start[1].z)};
}

// Extend the public sidewalk to the entire commercial facade, without
// moving buildings, changing the street or paving residential gardens.
export function commercialFrontage(lot,link,strip,network,index){
  if(!network.beachfront||lot.manual||!lot.model?.modular||
    lot.model.category!=='commercial'||lot.model.footprint||
    link.door.rear||link.destination!=='street')return null;
  const front=lot.depth/2-.04,half=lot.width/2+Math.min(.5,lot.model.lotMargin??.5);
  const nx=Math.sin(lot.yaw),nz=Math.cos(lot.yaw);
  const a={...localToWorld(lot,0,front),y:strip.a.y};
  let length=(strip.b.x-a.x)*nx+(strip.b.z-a.z)*nz;
  if(length<.05||length>30)return null;
  const at=(u,v)=>localToWorld(lot,u,front+v);
  const contains=(map,p)=>map?.get(chunkKey(Math.floor(p.x/N),Math.floor(p.z/N)))?.some(e=>pointInConvex(e.polygon,p.x,p.z));
  const docks=v=>Array.from({length:Math.ceil(2*half)+1},(_,i)=>at(-half+2*half*i/Math.ceil(2*half),v))
    .every(p=>contains(network.sidewalk,p)&&!contains(network.asphalt,p)&&coastDistance(p.x,p.z)>=1);
  // Curved sidewalks need a slightly deeper apron than the central door.
  const limit=length+2.4;
  while(!docks(length)&&length<limit)length+=.1;
  if(!docks(length))return null;
  const b={...at(0,length),y:strip.b.y};
  const polygon=[at(-half,0),at(half,0),at(half,length),at(-half,length)];
  if(polygonArea(polygon)<0)polygon.reverse();
  const minX=Math.floor(Math.min(...polygon.map(p=>p.x))/N),maxX=Math.floor(Math.max(...polygon.map(p=>p.x))/N);
  const minZ=Math.floor(Math.min(...polygon.map(p=>p.z))/N),maxZ=Math.floor(Math.max(...polygon.map(p=>p.z))/N);
  for(let cx=minX;cx<=maxX;cx++)for(let cz=minZ;cz<=maxZ;cz++){
    const key=chunkKey(cx,cz);
    if(network.asphalt.get(key)?.some(e=>intersectConvex(polygon,e.polygon).length))return null;
    if(index.accessChunks.get(key)?.some(other=>other!==lot&&intersectConvex(polygon,other.polygon).length))return null;
  }
  return {polygon,a,b,dx:nx*length,dz:nz*length,length,width:half*2,
    run:Math.max(.05,length-.15),frontage:true};
}

// At acute corners a strip of grass can be trapped between two walks.
// Project each nearby street edge onto the side of the approach. Only
// bridge the longitudinal interval that actually faces the other walk.
export function closeCornerGaps(strip,streets,blocked=[],reach=.9){
  const result=[],tx=strip.dx/strip.length,tz=strip.dz/strip.length;
  for(const side of [-1,1]){
    const nx=-tz*side,nz=tx*side;
    const at=(d,w)=>({x:strip.a.x+tx*d+nx*(strip.width/2+w),z:strip.a.z+tz*d+nz*(strip.width/2+w)});
    const band=[at(0,0),at(strip.length,0),at(strip.length,reach),at(0,reach)];
    if(side<0)band.reverse();
    const xs=band.map(p=>p.x),zs=band.map(p=>p.z);
    const left=Math.min(...xs),right=Math.max(...xs),back=Math.min(...zs),front=Math.max(...zs);
    for(const {polygon} of streets){
      if(polygon.every(p=>p.x<left)||polygon.every(p=>p.x>right)||
         polygon.every(p=>p.z<back)||polygon.every(p=>p.z>front))continue;
      const contact=intersectConvex(polygon,band);
      if(!contact.length)continue;
      for(let i=0;i<contact.length;i++){
        const a=contact[i],b=contact[(i+1)%contact.length];
        const u=(a.x-strip.a.x)*tx+(a.z-strip.a.z)*tz;
        const v=(b.x-strip.a.x)*tx+(b.z-strip.a.z)*tz;
        // Only the near side of the clipped polygon faces this access.
        if((v-u)*side<.001)continue;
        const patch=[at(u,0),at(v,0),b,a].filter((p,i,ring)=>{
          const q=ring.at(i-1);
          return Math.hypot(p.x-q.x,p.z-q.z)>1e-6;
        });
        if(polygonArea(patch)<.0001)continue;
        if(blocked.some(l=>intersectConvex(patch,l.polygon).length))continue;
        result.push({polygon:patch});
      }
    }
  }
  return result;
}

function erase(entries,brush){
  if(!brush.length)return entries;
  const kept=[];
  for(const entry of entries){
    let parts=[entry.polygon];
    for(const mask of brush)parts=parts.flatMap(p=>subtractConvex(p,mask.polygon));
    for(const polygon of parts)kept.push({polygon,roadId:entry.roadId});
  }
  return kept;
}

// All heights live on the same world lattice as the terrain. The worker
// interpolates a single plane per triangle, even across a T junction.
export function attachWalks(network,index,terrain,elevation=terrain){
  // Cache only active neighbourhoods. Edits replace the source index.
  const nearby=new Map(),hill=hillsideWalks(network,index);
  function stripsFor(key){
    if(nearby.has(key))return nearby.get(key);
    const strips=[];
    for(const lot of index.accessChunks.get(key)??[]){
      if(lot.model?.hill&&!lot.manual)continue;
      for(const link of index.accessFor(lot)){
        const strip=entranceStrip(link);
        if(!strip)continue;
        // A diagonal approach can hit the street with one corner metres
        // before the other. End the ramp at first contact, then use a landing.
        strip.run=strip.length;
        if(link.destination==='street'){
          for(const pair of link.sections){
            if(!pair.some(p=>isOfficialPaved(p.x,p.z,network)))continue;
            const q=middle(pair);
            strip.run=Math.min(strip.length,Math.max(Math.abs(strip.b.y-strip.a.y)*2,
              Math.max(strip.length*.5,Math.hypot(q.x-strip.a.x,q.z-strip.a.z)-.5)));
            break;
          }
        }
        strips.push(strip);
        const frontage=commercialFrontage(lot,link,strip,network,index);
        if(frontage)strips.push(frontage);
      }
    }
    if(nearby.size>=256)nearby.delete(nearby.keys().next().value);
    nearby.set(key,strips);
    return strips;
  }
  index.clearWalks=()=>{nearby.clear();hill.clear();};
  index.hillWalkBed=hill.bed;
  function entranceLevel(x,z,key,base){
    let best=Infinity,level,weight=0;
    for(const s of stripsFor(key)){
      const along=((x-s.a.x)*s.dx+(z-s.a.z)*s.dz)/s.length;
      const cross=Math.abs((x-s.a.x)*s.dz-(z-s.a.z)*s.dx)/s.length;
      const d=Math.max(-along,along-s.length,cross-s.width/2);
      if(d>=best||d>1.85)continue;
      const t=clamp((d-1.42)/.43,0,1);
      weight=1-t*t*(3-2*t);
      best=d;
      level=s.a.y+(s.b.y-s.a.y)*clamp(along/s.run,0,1);
    }
    return level===undefined?undefined:base+(level-base)*weight;
  }
  // Each intersection of two curb lines owns a shared corner landing.
  const corners=new Map();
  function cornerHeight(x,z,base){
    const cx=Math.floor(x/N),cz=Math.floor(z/N),key=chunkKey(cx,cz);
    if(!corners.has(key)){
      const edges=[],points=[],seen=new Set();
      for(let u=cx-1;u<=cx+1;u++)for(let v=cz-1;v<=cz+1;v++)
      for(const seg of network.segments.get(chunkKey(u,v))??[]){
        if(seen.has(seg))continue;
        seen.add(seg);
        const {a,b,road}=seg,dx=b.x-a.x,dz=b.z-a.z;
        const r=road.width*.5/(Math.hypot(dx,dz)||1);
        for(const side of [-1,1]){
          const ax=a.x-side*r*dz,az=a.z+side*r*dx;
          if(Math.max(ax,ax+dx)<cx*N-6||Math.min(ax,ax+dx)>(cx+1)*N+6||
             Math.max(az,az+dz)<cz*N-6||Math.min(az,az+dz)>(cz+1)*N+6)continue;
          for(const e of edges){
            if(e.road===road)continue;
            const det=dx*e.dz-dz*e.dx;
            if(Math.abs(det)<1e-6)continue;
            const t=((e.x-ax)*e.dz-(e.z-az)*e.dx)/det;
            const q=((e.x-ax)*dz-(e.z-az)*dx)/det;
            if(t<0||t>1||q<0||q>1)continue;
            const px=ax+t*dx,pz=az+t*dz;
            points.push({x:px,z:pz,h:officialRoadBase(px,pz,network)+PAVEMENT_LIFT+CURB});
          }
          edges.push({x:ax,z:az,dx,dz,road});
        }
      }
      if(corners.size>=256)corners.delete(corners.keys().next().value);
      corners.set(key,points);
    }
    let best=5,h=base;
    for(const p of corners.get(key)){
      const d=Math.hypot(x-p.x,z-p.z);
      if(d>=best)continue;
      best=d;
      const t=clamp((5-d)/2,0,1);
      h=base+(p.h-base)*t*t*(3-2*t);
    }
    return h;
  }
  // A whole transverse section shares one longitudinal station. Extend
  // past both edges so triangles clipped at the curb keep that grade.
  function streetTop(x,z){
    if(!network.segments)return;
    let best=Infinity,section;
    for(let ix=Math.floor((x-1.42)/N);ix<=Math.floor((x+1.42)/N);ix++)
    for(let iz=Math.floor((z-1.42)/N);iz<=Math.floor((z+1.42)/N);iz++)
    for(const {a,b,road} of network.segments.get(chunkKey(ix,iz))??[]){
      const dx=b.x-a.x,dz=b.z-a.z;
      const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
      const u=x-a.x-dx*t,v=z-a.z-dz*t,r=Math.hypot(u,v),d=r-road.width/2;
      if(d>=best||d>road.sidewalk+.85||r<.001)continue;
      best=d;
      section={nx:u/r,nz:v/r,width:road.sidewalk,kind:road.kind,hill:road.hill,urban:road.phase2District};
    }
    if(!section||best< -1.42)return;
    const {nx,nz,width}=section,ex=x-nx*best,ez=z-nz*best;
    const mx=ex+nx*width/2,mz=ez+nz*width/2;
    const key=chunkKey(Math.floor(mx/N),Math.floor(mz/N));
    const base=officialRoadBase(ex,ez,network)+PAVEMENT_LIFT;
    const lift=curbHeight(mx,mz,cutsAt(network,key));
    // Entrances meet the sloped street at its outside edge. Do not stamp
    // the level doorway onto the full width of a longitudinal sidewalk.
    if(section.hill||section.urban)return base+lift;
    if(network.beachfront&&best<=width&&(section.kind==="avenue"||section.kind==="diagonal"||section.kind==="arterial"))return base+lift;
    const sx=ex+nx*width,sz=ez+nz*width;
    const k=chunkKey(Math.floor(sx/N),Math.floor(sz/N));
    const h=entranceLevel(sx,sz,k,base+lift);
    if(best>width&&h!==undefined){
      const approach=entranceLevel(x,z,chunkKey(Math.floor(x/N),Math.floor(z/N)),base+lift);
      if(approach!==undefined)return clamp(approach,base-.12,base+.4);
    }
    return h!==undefined?clamp(h,base+.006,base+.35):cornerHeight(ex,ez,base+CURB)+lift-CURB;
  }
  index.streetBed=(x,z,key,base)=>{
    const h=streetTop(x,z);
    return h===undefined?base:clamp(base,h-.26,h-.025);
  };
  index.supportHeight=(x,z,key,base)=>{
    const h=streetTop(x,z);
    if(h!==undefined)return clamp(base,h-.26,h-.025);
    const level=entranceLevel(x,z,key,base+CURB);
    if(level===undefined)return base;
    const delta=level-CURB-base;
    return base+clamp(delta,-1.5,1.5);
  };
  network.hasWalks=key=>index.accessChunks.has(key)||index.paving?.has(key);
  network.walkLayer=(cx,cz,streets,walks,deck,cuts=[])=>{
    const key=chunkKey(cx,cz),x0=cx*N,z0=cz*N;
    const box=rectangle(x0+N/2,z0+N/2,0,N,N);
    const generated=[...streets];
    const add=(list,shape)=>{
      const polygon=intersectConvex(shape.polygon,box);
      if(polygon.length)list.push({polygon,roadId:'walk'});
    };
    const local=stripsFor(key);
    if(local.length){
      // Include neighbours before clipping so the same patch is built on
      // both sides of a chunk boundary, even when the gap spans the seam.
      const streetsNear=new Set(streets),blocked=new Set();
      for(let u=cx-1;u<=cx+1;u++)for(let v=cz-1;v<=cz+1;v++){
        const k=chunkKey(u,v);
        for(const street of network.sidewalk.get(k)??[])streetsNear.add(street);
        for(const lot of index.collisionChunks?.get(k)??[])blocked.add(lot);
      }
      const obstacles=[...blocked];
      for(const strip of local){
        add(generated,strip);
        for(const patch of strip.frontage?[]:closeCornerGaps(strip,streetsNear,obstacles))add(generated,patch);
      }
    }
    const sidewalk=erase(generated,index.erasers?.get(key)??[]);
    const terraces=hill.forChunk(cx,cz,index.erasers?.get(key)??[]);
    for(const part of index.paving?.get(key)??[])add(sidewalk,part);
    const ground=deck.slice(),top=new Float64Array(deck.length);
    const sampled=new Uint8Array(deck.length);
    function sample(x,z){
      const i=(z-z0)*(N+1)+x-x0;
      if(sampled[i])return;
      sampled[i]=1;
      const h=streetTop(x,z);
      if(h!==undefined){
        const k=chunkKey(Math.floor(x/N),Math.floor(z/N));
        const asphalt=network.asphalt.get(k)?.some(e=>pointInConvex(e.polygon,x,z));
        top[i]=asphalt?clamp(h,deck[i]+.025,deck[i]+.27):h;
        ground[i]=asphalt?deck[i]:hill.bed(x,z,k,clamp(deck[i],h-.26,h-.025));
        return;
      }
      if(isOfficialPaved(x,z,network)){
        top[i]=walks[i]+PAVEMENT_LIFT+curbHeight(x,z,cuts);
        return;
      }
      const y=ground[i]=elevation(x,z);
      const k=chunkKey(Math.floor(x/N),Math.floor(z/N));
      let level=entranceLevel(x,z,k,y+CURB);
      if(level===undefined){
        level=y+CURB;
        const paths=index.pathHalo?.get(k)?.filter(p=>projection(p,x,z).distance<=p.width/2+1.42);
        if(paths?.length)level=alleyHeight(paths,x,z,terrain);
      }
      top[i]=clamp(level,y+.025,y+.27);
    }
    for(const {polygon} of [...sidewalk,...terraces]){
      const xs=polygon.map(p=>p.x),zs=polygon.map(p=>p.z);
      const x1=Math.min(x0+N,Math.ceil(Math.max(...xs))),z1=Math.min(z0+N,Math.ceil(Math.max(...zs)));
      for(let z=Math.max(z0,Math.floor(Math.min(...zs)));z<=z1;z++)
      for(let x=Math.max(x0,Math.floor(Math.min(...xs)));x<=x1;x++)sample(x,z);
    }
    return {sidewalk,ground,top,terraces};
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



