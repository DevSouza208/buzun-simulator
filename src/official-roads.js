import {SUBURB} from './suburb.js?v=0.0.188';
import {LUZ_ROUNDABOUT,ringParts,plazaRadius} from './plaza-roundabout.js?v=0.0.188';
import {canalDistance} from './canal-avenues.js?v=0.0.188';
import {EAST} from './diagonal.js?v=0.0.188';
import {AXIS,LENGTH,ISLAND,LANE,WALK,ENSEADAS_STATION,breaks,gardens,medianReturns} from './boulevard.js?v=0.0.188';
// Boulevard and beachfront promenade.
// Independent of WebGL. The index contains only vector geometry, never
// millions of world cells; fine triangulation is generated per active chunk.
import {curbHeight,curbWalls} from './curbs.js?v=0.0.188';
import {coastalGraph,PROMENADE,END} from './orla.js?v=0.0.188';
import { CHUNK_SIZE, chunkAt,chunkKey } from './chunks.js?v=0.0.188';
import { MAP_SIZE, HALF_MAP, SEA_LEVEL, OFFICIAL_SPAWNS, officialElevation, officialTerrainHeight, constrainCoast, coastDistance, isOfficialLand, canDriveOfficial, stopAtOfficialBoundary } from './official-map.js?v=0.0.188';

import { urbanBaseElevation,officialDistrictAt } from './official-urban.js?v=0.0.188';
import { ribbonPolygons,isCovered,pointInConvex,indexFootprints,surfaceTiles,meshFromTiles,intersectConvex,polygonArea,subtractConvex } from './road-surface.js?v=0.0.188';

export const ROAD_TYPES=Object.freeze({
  diagonal:{width:21,lanes:3,laneWidth:3.5,sidewalk:7},
  avenue:{width:2*(ISLAND+2*LANE),lanes:2,laneWidth:LANE,sidewalk:WALK},
  arterial:{width:14,lanes:2,laneWidth:3.5,sidewalk:4},
  collector:{width:13.6,lanes:2,sidewalk:3},
  slip:{width:4.2,lanes:1,laneWidth:4.2,sidewalk:2.2},
  local:{width:7.2,lanes:1,sidewalk:2},
  neighborhood:{width:4.6,lanes:1,sidewalk:1.4},
});
// Single source for the NPC speed and the posted speed limit (dashboard km/h).
export const TRAFFIC_LIMITS=Object.freeze({collector:50,avenue:60,diagonal:60,arterial:50,slip:25,local:30,neighborhood:20});
export const BRIDGE_LEVEL=3.4;
export const ROAD_SIGN=Object.freeze({poleDiameter:.075,poleHeight:2.7,centerHeight:2.65,backThickness:.035,backOffset:.065,faceOffset:.087});
export function roadSignPose(p,ground){
  const {poleHeight,centerHeight,backOffset,faceOffset}=ROAD_SIGN;
  return {pole:[p.x,ground+poleHeight/2,p.z],
    back:[p.x-p.tx*backOffset,ground+centerHeight,p.z-p.tz*backOffset],
    face:[p.x-p.tx*faceOffset,ground+centerHeight,p.z-p.tz*faceOffset],
    yaw:Math.atan2(-p.tx,-p.tz)};
}
export const PAVEMENT_LIFT=.055;
export const HUMP_HEIGHT=.16, HUMP_LENGTH=3.6, HUMP_SPACING=110;
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const norm=(x,z)=>{const len=Math.hypot(x,z)||1;return {tx:x/len,tz:z/len}};
const across=(p,d)=>({x:p.x-p.tz*d,z:p.z+p.tx*d});

// Round traced corners without moving an intersection endpoint.
function smoothSamples(points){
  const raw=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    const l=distance(a,b),r=distance(b,c);if(l<.1||r<.1)continue;
    const trim=Math.min(30,l*.35,r*.35);
    const enter=lerp(b,a,trim/l),exit=lerp(b,c,trim/r);
    raw.push(enter);
    const count=Math.max(2,Math.ceil(trim/2));
    for(let j=1;j<=count;j++){
      const t=j/count;raw.push(lerp(lerp(enter,b,t),lerp(b,exit,t),t));
    }
  }
  raw.push(points.at(-1));
  const dense=[raw[0]];
  for(let i=1;i<raw.length;i++){
    const a=raw[i-1],b=raw[i],len=distance(a,b);if(len<.01)continue;
    const steps=Math.ceil(len/5);
    for(let j=1;j<=steps;j++)dense.push(lerp(a,b,j/steps));
  }
  let s=0;
  return dense.map((p,i)=>{
    if(i)s+=distance(dense[i-1],p);
    const a=dense[Math.max(0,i-1)],b=dense[Math.min(dense.length-1,i+1)];
    return {...p,...norm(b.x-a.x,b.z-a.z),s};
  });
}
// Join the inside edges of two approaches with a tangent, rounded curb.
// The fan is indexed as convex triangles, so rendering, physics and road
// marking clearance all see exactly the same intersection footprint.
function cornerFans(node,sidewalk){
  const directions=node.roads.map(road=>{
    const atStart=road.a===node.id,p=atStart?road.samples[0]:road.samples.at(-1);
    const sign=atStart?1:-1, x=p.tx*sign,z=p.tz*sign;
    const half=road.width/2,outer=sidewalk?road.sidewalk:0;
    const left=half+(sidewalk&&road.kind==='collector'&&sign>0?PROMENADE:outer);
    const right=half+(sidewalk&&road.kind==='collector'&&sign<0?PROMENADE:outer);
    return {x,z,left,right,road,sign,s:p.s,angle:Math.atan2(z,x)};
  });
  // An uninterrupted parent contributes two independent arms at a T or X.
  if(node.residentialJunction){
    const {road,s}=node.residentialJunction,p=pointAtRoad(road,s);
    const half=road.width/2+(sidewalk?road.sidewalk:0);
    for(const sign of [-1,1]){
      const x=p.tx*sign,z=p.tz*sign;
      directions.push({x,z,left:half,right:half,road,sign,s,angle:Math.atan2(z,x)});
    }
  }
  directions.sort((a,b)=>a.angle-b.angle);
  const fans=[];
  const actualEdges=node.hill||node.roads.some(r=>r.hill);
  function edgePath(arm,length,offset){
    const {road,sign,s}=arm,end=clamp(s+sign*length,0,road.length);
    const exact=station=>{
      const samples=road.samples;
      let lo=0,hi=samples.length-1;
      while(lo+1<hi){const mid=(lo+hi)>>1;if(samples[mid].s<=station)lo=mid;else hi=mid;}
      const a=samples[lo],b=samples[hi];
      return lerp(across(a,offset*sign),across(b,offset*sign),clamp((station-a.s)/(b.s-a.s||1),0,1));
    };
    const between=road.samples.filter(p=>p.s>Math.min(s,end)&&p.s<Math.max(s,end));
    if(sign<0)between.reverse();
    return [exact(s),...between.map(p=>across(p,offset*sign)),exact(end)];
  }
  for(let i=0;i<directions.length;i++){
    const a=directions[i],b=directions[(i+1)%directions.length];
    const det=a.x*b.z-a.z*b.x;
    if(Math.abs(det)<.05)continue; // Opposing through lanes have no inside corner.
    const u={x:node.x-a.z*a.left,z:node.z+a.x*a.left};
    const v={x:node.x+b.z*b.right,z:node.z-b.x*b.right};
    if(det<0){
      // Outside of a bend: a compact bevel joins the two road edges.
      const polygon=[{x:node.x,z:node.z},u,v];
      if(polygonArea(polygon)<0)polygon.reverse();
      fans.push({roadId:sidewalk?'sidewalk':'node-'+node.id,polygon});
      continue;
    }
    const dx=v.x-u.x,dz=v.z-u.z;
    const t=(dx*b.z-dz*b.x)/det,q=(dx*a.z-dz*a.x)/det;
    const c={x:u.x+a.x*t,z:u.z+a.z*t};
    if(actualEdges){
      // Follow the actual sampled edges instead of extrapolating a tangent
      // across a bend. The fan and the road ribbons then share their border.
      const pa=edgePath(a,clamp(t+6,3,12),a.left);
      const pb=edgePath(b,clamp(q+6,3,12),-b.right);
      const start=pa.at(-1),end=pb.at(-1);
      const radius=distance(node,c),control=radius>10?lerp(node,c,10/radius):c;
      const boundary=[...pa];
      for(let j=1;j<12;j++){
        const f=j/12;
        boundary.push(lerp(lerp(start,control,f),lerp(control,end,f),f));
      }
      boundary.push(...pb.reverse());
      for(let j=1;j<boundary.length;j++){
        const polygon=[{x:node.x,z:node.z},boundary[j-1],boundary[j]];
        if(polygonArea(polygon)<0)polygon.reverse();
        if(polygonArea(polygon)>1e-9)fans.push({roadId:sidewalk?'sidewalk':'node-'+node.id,polygon});
      }
      continue;
    }
    // At the obtuse corner the wider diagonal may intersect the
    // narrower road just behind its endpoint. Close that small cap too.
    for(const endpoint of [t<0?u:null,q<0?v:null].filter(Boolean)){
      const polygon=[{x:node.x,z:node.z},c,endpoint];
      if(polygonArea(polygon)<0)polygon.reverse();
      fans.push({roadId:sidewalk?'sidewalk':'node-'+node.id,polygon});
    }
    const run=Math.max(node.residentialJunction?(sidewalk?4:6):(sidewalk?7:9),-t+3,-q+3);
    const start={x:c.x+a.x*run,z:c.z+a.z*run},end={x:c.x+b.x*run,z:c.z+b.z*run};
    let prev=start;
    for(let j=1;j<=12;j++){
      const f=j/12,next=lerp(lerp(start,c,f),lerp(c,end,f),f);
      const polygon=[c,prev,next];if(polygonArea(polygon)<0)polygon.reverse();
      fans.push({roadId:sidewalk?'sidewalk':'node-'+node.id,polygon});
      prev=next;
    }
  }
  return fans;
}
function put(index,entry,polygon=entry.polygon){
  const minX=Math.min(...polygon.map(p=>p.x)),maxX=Math.max(...polygon.map(p=>p.x));
  const minZ=Math.min(...polygon.map(p=>p.z)),maxZ=Math.max(...polygon.map(p=>p.z));
  for(let z=Math.floor(minZ/CHUNK_SIZE);z<=Math.floor(maxZ/CHUNK_SIZE);z++)
    for(let x=Math.floor(minX/CHUNK_SIZE);x<=Math.floor(maxX/CHUNK_SIZE);x++){
      const key=chunkKey(x,z);let list=index.get(key);
      if(!list)index.set(key,list=[]);list.push(entry);
    }
}
function putPoint(index,p){
  const c=chunkAt(p.x,p.z),key=chunkKey(c.x,c.z);
  if(!index.has(key))index.set(key,[]);index.get(key).push(p);
}
function entriesAt(index,x,z){const c=chunkAt(x,z);return index.get(chunkKey(c.x,c.z))??[];}
function covered(index,x,z,ignore=null){
  return entriesAt(index,x,z).some(e=>(ignore===null||e.roadId!==ignore)&&pointInConvex(e.polygon,x,z));
}
function section(a,b,left,right,id){
  return ribbonPolygons([a,b],left,right,id)[0]??null;
}

export function pointAtRoad(road,s){
  const points=road.samples,target=clamp(s,0,road.length);
  let lo=0,hi=points.length-1;
  while(lo+1<hi){const mid=(lo+hi)>>1;if(points[mid].s<=target)lo=mid;else hi=mid;}
  const a=points[lo],b=points[hi],t=clamp((target-a.s)/(b.s-a.s||1),0,1);
  return {...lerp(a,b,t),...norm(a.tx+(b.tx-a.tx)*t,a.tz+(b.tz-a.tz)*t),s:target};
}
function sampleRange(road,start,end){
  if(end<=start)return [];
  const points=[pointAtRoad(road,start)];
  // Only approach markings (short ranges) use this; binary lookup in pointAtRoad.
  const n=Math.ceil((end-start)/2.5);
  for(let i=1;i<=n;i++)points.push(pointAtRoad(road,start+(end-start)*i/n));
  return points;
}
function band(road,start,end,left,right,id=road.id){
  const samples=sampleRange(road,clamp(start,0,road.length),clamp(end,0,road.length));
  return samples.length>1?ribbonPolygons(samples,left,right,id):[];
}
function checkClear(index,road,s){
  const p=pointAtRoad(road,s),half=road.width/2;
  return [-half+.1,0,half-.1].every(d=>{
    const q=across(p,d);return !covered(index,q.x,q.z,road.id);
  });
}
function groupApproaches(approaches){
  const groups=[];
  for(const a of approaches){
    const compatible=groups.find(g=>g.length===1&&g[0].road.kind===a.road.kind&&g[0].ox*a.ox+g[0].oz*a.oz<-.88);
    if(compatible)compatible.push(a);else groups.push([a]);
  }
  return groups;
}

// Grade-limited centerline profiles. The shared intersection vertices make
// every branch meet at the same altitude. Two shortest-path envelopes bound
// each sample from above/below; their midpoint retains the terrain shape
// without reproducing abrupt raster-height jumps.
function gradeTarget(p){
  const y=officialElevation(p.x,p.z);
  return canalDistance(p.x,p.z)<29?Math.max(BRIDGE_LEVEL,y):y<SEA_LEVEL+.5?BRIDGE_LEVEL:y;
}
function gradeProfiles(roads,nodes){
  const vertices=nodes.map(n=>({y:gradeTarget(n),links:[]}));
  for(const r of roads){
    let prev=r.a;
    r.samples.forEach((p,i)=>{
      const id=i===0?r.a:i===r.samples.length-1?r.b:vertices.push({y:gradeTarget(p),links:[]})-1;
      p.profileId=id;
      if(i){const cost=(p.s-r.samples[i-1].s)*(r.kind==='avenue'?.10:.13);vertices[prev].links.push([id,cost]);vertices[id].links.push([prev,cost]);}
      prev=id;
    });
  }
  function envelope(sign){
    const values=vertices.map(v=>v.y*sign),heap=[];
    function push(id,value){let i=heap.length;heap.push([id,value]);while(i>0){const p=(i-1)>>1;if(heap[p][1]<=value)break;heap[i]=heap[p];i=p;heap[i]=[id,value];}}
    function pop(){const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1][1]<heap[c][1])c++;if(heap[c][1]>=last[1])break;heap[i]=heap[c];i=c;}heap[i]=last;}return first;}
    values.forEach((v,i)=>{if(Number.isFinite(v))push(i,v);});
    while(heap.length){const [id,value]=pop();if(value!==values[id])continue;for(const [other,cost] of vertices[id].links){const next=value+cost;if(next<values[other]){values[other]=next;push(other,next);}}}
    return values;
  }
  const lower=envelope(1),upper=envelope(-1);
  for(const r of roads)for(const p of r.samples)p.y=(lower[p.profileId]-upper[p.profileId])/2;
}
const PROFILE_STEP=4,PROFILE_CACHE_LIMIT=40000;
function profileGrid(network,x,z){
  const key=x+','+z,cache=network.profileCache;
  if(cache.has(key))return cache.get(key);
  const original=officialElevation(x,z);
  const candidates=entriesAt(network.profileIndex,x,z);
  let nearest=Infinity,shoulderNearest=Infinity,edgeDistance=Infinity;
  const closest=new Map(),shoulders=new Map();
  for(const {road,a,b} of candidates){
    const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
    const d=Math.hypot(x-a.x-dx*t,z-a.z-dz*t),outer=road.width/2+road.sidewalk;
    if(d>outer+52)continue;
    const y=a.y+(b.y-a.y)*t;
    edgeDistance=Math.min(edgeDistance,d-outer);
    const source=road.sourceId??road.id,shoulder=shoulders.get(source);
    if(!shoulder||d<shoulder.d)shoulders.set(source,{d,y});
    shoulderNearest=Math.min(shoulderNearest,d);
    // Keep the original deck algorithm and candidate range unchanged.
    if(d>outer+(road.pedestrian?4:28))continue;
    const prior=closest.get(source);if(prior&&prior.d<=d)continue;
    closest.set(source,{d,y});nearest=Math.min(nearest,d);
  }
  let sum=0,total=0;
  for(const {d,y} of closest.values()){const w=Math.max(0,1-(d-nearest)/8)**2/(1+d*.1);sum+=y*w;total+=w;}
  const deck=total?sum/total:original<SEA_LEVEL+.5?BRIDGE_LEVEL:original;
  // Off-road ground follows an urban surface interpolated from road
  // grades. Broad, eased shoulders connect to that surface instead of
  // dropping abruptly back into the old raster's valleys.
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  let shoulderSum=0,shoulderTotal=0;
  for(const {d,y} of shoulders.values()){
    const w=Math.max(0,1-(d-shoulderNearest)/24)**2/(1+d*.06);
    shoulderSum+=y*w;shoulderTotal+=w;
  }
  const shoulder=shoulderTotal?shoulderSum/shoulderTotal:deck;
  const mix=smooth((edgeDistance-5)/12);
  const anchor=deck+(shoulder-deck)*mix;
  const base=urbanBaseElevation(x,z),weight=1-smooth((edgeDistance-5)/47);
  const terrain=original<=0?original:base+(anchor-base)*weight*clamp(original/2,0,1);
  const result={deck,terrain};
  if(cache.size>=PROFILE_CACHE_LIMIT)cache.delete(cache.keys().next().value);
  cache.set(key,result);return result;
}
function profileVertex(network,x,z,field){
  const ix=Math.floor(x/PROFILE_STEP)*PROFILE_STEP,iz=Math.floor(z/PROFILE_STEP)*PROFILE_STEP;
  const u=(x-ix)/PROFILE_STEP,v=(z-iz)/PROFILE_STEP;
  const a=profileGrid(network,ix,iz)[field],b=profileGrid(network,ix+PROFILE_STEP,iz)[field],
    c=profileGrid(network,ix,iz+PROFILE_STEP)[field],d=profileGrid(network,ix+PROFILE_STEP,iz+PROFILE_STEP)[field];
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
}
function triangleHeight(x,z,vertex){
  const ix=Math.floor(x),iz=Math.floor(z),u=x-ix,v=z-iz;
  const a=vertex(ix,iz),b=vertex(ix+1,iz),c=vertex(ix,iz+1);
  if(u+v<=1)return a+u*(b-a)+v*(c-a);
  const d=vertex(ix+1,iz+1);return d+(1-u)*(c-d)+(1-v)*(b-d);
}
export function officialRoadBase(x,z,network=getOfficialNetwork()){
  return triangleHeight(x,z,(a,b)=>profileVertex(network,a,b,'deck'));
}
export function roadTerrainElevation(x,z,network=getOfficialNetwork()){
  // Between roads, use the continuous urban control surface.
  if(!entriesAt(network.profileIndex,x,z).length)return urbanBaseElevation(x,z);
  const d=coastDistance(x,z);
  // Wet bridge spans remain open beneath the deck. Dry waterfront
  // sidewalks have solid ground beneath them, not floating slabs.
  if(d>0&&d<31&&covered(network.sidewalk,x,z))return profileVertex(network,x,z,'deck');
  return constrainCoast(x,z,profileVertex(network,x,z,'terrain'));
}
export function roadTerrainHeight(x,z,network=getOfficialNetwork()){
  return triangleHeight(x,z,(a,b)=>roadTerrainElevation(a,b,network));
}
// Authored traffic-calming humps and dry residential local streets, with
// a smooth raised surface (not a fake speed cap) and yellow bars.
function installResidentialHumps(network){
  const {roads,asphalt}=network;
  const humps=[],humpIndex=new Map(),humpPaint=new Map();
  function addHump(road,s){
    const p=pointAtRoad(road,s);
    const half=road.width/2,halfLength=HUMP_LENGTH/2;
    const polygon=[{x:p.x-p.tx*halfLength+p.tz*half,z:p.z-p.tz*halfLength-p.tx*half},
      {x:p.x+p.tx*halfLength+p.tz*half,z:p.z+p.tz*halfLength-p.tx*half},
      {x:p.x+p.tx*halfLength-p.tz*half,z:p.z+p.tz*halfLength+p.tx*half},
      {x:p.x-p.tx*halfLength-p.tz*half,z:p.z-p.tz*halfLength+p.tx*half}];
    const hump={x:p.x,z:p.z,tx:p.tx,tz:p.tz,s,roadId:road.id,half,halfLength,polygon};
    humps.push(hump);put(humpIndex,hump);
    for(const off of [-halfLength*.62,0,halfLength*.62])
      for(const e of band(road,s+off-.19,s+off+.19,-half+.28,half-.28))put(humpPaint,e);
  }
  // Travessias escolhidas recebem uma lombada física separada da pintura zebra.
  for(const crossing of network.midblockCrossings??[]){
    if(crossing.control==='hump')addHump(crossing.road,crossing.humpS);
  }
  for(const road of roads){
    if(Number.isFinite(road.humpS))addHump(road,road.humpS);
    if(road.kind!=='local'&&road.kind!=='neighborhood')continue;
    let last=-Infinity;
    const start=Math.max(26,road.markStart+20),end=Math.min(road.length-26,road.markEnd-20);
    for(let s=start+12;s<end;s+=10){
      if(s-last<HUMP_SPACING||(road.junctionGaps??[]).some(([a,b])=>s>a-16&&s<b+16))continue;
      const p=pointAtRoad(road,s),a=pointAtRoad(road,s-5),b=pointAtRoad(road,s+5);
      if(a.tx*b.tx+a.tz*b.tz<.982)continue;
      const reach=road.width/2+road.sidewalk+6;
      const residential=[-1,1].some(side=>[-8,0,8].every(off=>{
        const q=across(pointAtRoad(road,s+off),reach*side);
        return officialDistrictAt(q.x,q.z,'local')==='residential'&&isOfficialLand(q.x,q.z);
      }));
      if(!residential||![-5,0,5].every(off=>{
        const q=pointAtRoad(road,s+off);
        return checkClear(asphalt,road,s+off)&&[-1,0,1].every(k=>{const v=across(q,k*road.width/2);return isOfficialLand(v.x,v.z);});
      }))continue;
      const grade=Math.abs(officialRoadBase(a.x,a.z,network)-officialRoadBase(b.x,b.z,network))/10;
      if(grade>.08)continue;
      addHump(road,s);
      last=s;
    }
  }
  // Placas de advertência antes da lombada, no lado direito de cada sentido.
  // Um único chunk é dono de cada placa, inclusive nas bordas da malha.
  const humpSignIndex=new Map();
  for(const hump of humps){
    const road=roads.find(r=>r.id===hump.roadId);
    for(const dir of road.oneWay?[1]:[1,-1]){
      let sign=null;
      const distances=road.oneWay?[16,12,8,5]:[24,20,16,12,8,5];
      for(const advance of distances){
        const s=hump.s-dir*advance;
        if(s<1||s>road.length-1)continue;
        const p=pointAtRoad(road,s);
        for(let margin=1; margin<road.sidewalk; margin+=.4){
          const q=across(p,dir*(road.width/2+margin));
          if(covered(asphalt,q.x,q.z)||!covered(network.sidewalk,q.x,q.z))continue;
          sign={...q,tx:p.tx*dir,tz:p.tz*dir,roadId:road.id,s,humpS:hump.s,dir};
          break;
        }
        if(sign)break;
      }
      if(sign)putPoint(humpSignIndex,sign);
    }
  }
  Object.assign(network,{humps,humpIndex,humpPaint,humpSignIndex});
}
// Place a limit after each junction and repeat it along longer stretches.
// Keep all signs clear of other posts, pedestrian crossings and bridge rails.
function installSpeedSigns(network){
  const {roads,asphalt,sidewalk,trafficJunctions}=network,speedSignIndex=new Map();
  const occupied=[...network.signalIndex.values(),...network.lampIndex.values(),...network.stopIndex.values(),...network.humpSignIndex.values()].flat();
  const clear=(x,z)=>occupied.every(p=>Math.hypot(p.x-x,p.z-z)>3.5)&&
    !entriesAt(network.crossings,x,z).some(p=>Math.hypot(p.x-x,p.z-z)<4);
  for(const road of roads){
    const gaps=trafficJunctions.filter(j=>j.roadId===road.id).sort((a,b)=>a.s-b.s);
    const ranges=[];let start=road.markStart;
    for(const j of gaps){ranges.push([start,j.s-j.gap]);start=j.s+j.gap;}
    ranges.push([start,road.markEnd]);
    for(const [lo,hi] of ranges){
      const length=hi-lo;if(length<12)continue;
      for(const dir of road.oneWay?[1]:[1,-1]){
        const entry=dir===1?lo:hi;
        for(let d=Math.min(16,length*.3);d<length-5;d+=180){
          let sign=null;
          for(const delta of [0,5,-4,8,10,-8,15,20,25,30,40]){
            const s=entry+dir*(d+delta);
            if(s<lo+4||s>hi-4||!checkClear(asphalt,road,s))continue;
            const p=pointAtRoad(road,s);
            for(let margin=.85;margin<road.sidewalk; margin+=.4){
              const q=across(p,dir*(road.width/2+margin));
              if(!covered(sidewalk,q.x,q.z)||covered(asphalt,q.x,q.z)||
                officialTerrainHeight(q.x,q.z)<SEA_LEVEL+.7||!clear(q.x,q.z))continue;
              sign={...q,tx:p.tx*dir,tz:p.tz*dir,roadId:road.id,dir,s,limit:TRAFFIC_LIMITS[road.kind]??30};break;
            }
            if(sign)break;
          }
          if(sign){putPoint(speedSignIndex,sign);occupied.push(sign);}
        }
      }
    }
  }
  network.speedSignIndex=speedSignIndex;
}
function humpVertex(x,z,network){
  let height=0;
  for(const h of entriesAt(network.humpIndex,x,z)){
    const dx=x-h.x,dz=z-h.z,along=Math.abs(dx*h.tx+dz*h.tz),across=Math.abs(-dx*h.tz+dz*h.tx);
    if(along>=h.halfLength||across>h.half+.01)continue;
    // A short crest keeps the one-metre mesh from shaving off the peak on diagonals.
    const ramp=Math.max(0,along-.4)/(h.halfLength-.4);
    height=Math.max(height,HUMP_HEIGHT*(1+Math.cos(Math.PI*ramp))/2);
  }
  return height;
}
export function officialRoadSurfaceHeight(x,z,network=getOfficialNetwork()){
  return officialRoadBase(x,z,network)+triangleHeight(x,z,(a,b)=>humpVertex(a,b,network));
}
function slipMarkings(road,asphalt,paint,crossings,stopIndex){
  // Only place a pedestrian crossing on the separate branch, not at a merge.
  for(let s=road.length*.36;!road.entranceRamp&&s<road.length*.65;s+=2){
    if(![-3,0,3].every(d=>checkClear(asphalt,road,s+d)))continue;
    const p=pointAtRoad(road,s);
    for(const side of [-1,1])addCurbCut(crossings,across(p,side*(road.width/2+road.sidewalk/2)),p,1.5,road.sidewalk/2+.65);
    for(let offset=-1.85;offset<1.85;offset+=.64)
      for(const stripe of band(road,s-1.35,s+1.35,offset,offset+.34))put(paint,stripe);
    break;
  }
  // White direction arrows on the isolated lane.
  const at=(p,u,v)=>({x:p.x+p.tx*u-p.tz*v,z:p.z+p.tz*u+p.tx*v});
  const shape=(p,coords)=>{const polygon=coords.map(([u,v])=>at(p,u,v));if(polygonArea(polygon)<0)polygon.reverse();put(paint,{roadId:road.id,polygon});};
  for(const fraction of [.26,.70]){
    const s=road.length*fraction;
    if(![-3,0,3].every(d=>checkClear(asphalt,road,s+d)))continue;
    const p=pointAtRoad(road,s);
    shape(p,[[-2,-.16],[.55,-.16],[.55,.16],[-2,.16]]);
    shape(p,[[.55,-.80],[2,0],[.55,.80]]);
  }
  if(road.entranceRamp){
    // Yield near the actual merge, not a signal or a full stop.
    for(let s=road.length-12;s>road.length*.4;s-=1){
      if(![-1,0,1].every(d=>checkClear(asphalt,road,s+d)))continue;
      const p=pointAtRoad(road,s),sign=across(p,road.width/2+.85);
      if(covered(asphalt,sign.x,sign.z))continue;
      road.yieldS=s;
      putPoint(stopIndex,{...sign,tx:p.tx,tz:p.tz,roadId:road.id,s,kind:'yield'});
      for(let v=-road.width/2+.32;v<road.width/2-.32;v+=.62)
        shape(p,[[-.38,v-.21],[.38,v],[-.38,v+.21]]);
      break;
    }
    return;
  }
  // Stop line before the outer lane merge, with a physical hump further back.
  for(let s=road.length-12;s>road.length*.65;s-=1){
    if(![-1,0,1].every(d=>checkClear(asphalt,road,s+d)))continue;
    const p=pointAtRoad(road,s),sign=across(p,road.width/2+1.15);
    if(covered(asphalt,sign.x,sign.z))continue;
    road.stopS=s;
    road.humpS=s-11;
    for(const e of band(road,s-.19,s+.19,-road.width/2+.15,road.width/2-.15,'stop-line:'+road.id))put(paint,e);
    putPoint(stopIndex,{...sign,tx:p.tx,tz:p.tz,roadId:road.id,s});
    break;
  }
}
// Keep the authored avenue station numbers intact. These real junctions
// split only the traffic lanes, not addresses or the avenue grade profiles.
function addResidentialStreet(nodes,roads){
  const z=-ENSEADAS_STATION,name='Rua das Enseadas';
  const at=(road,s)=>{
    const p=pointAtRoad(road,s),id=nodes.length;
    const i=road.samples.findIndex(v=>v.s>=s),a=road.samples[Math.max(0,i-1)],b=road.samples[i];
    const y=a.y+(b.y-a.y)*(s-a.s)/(b.s-a.s||1);
    const node={id,x:p.x,z:p.z,y,roads:[],radius:road.width/2+1,residentialJunction:{road,s}};
    nodes.push(node);return node;
  };
  const west=at(roads[6],-z),flores=at(roads[2],-z),luz=at(roads[3],roads[3].length*(1-88/600));
  const link=(a,b,via=[])=>{
    const samples=smoothSamples([a,...via,b]),length=samples.at(-1).s;
    // Smooth grade, matching the existing road deck at both junctions.
    const target=samples.map(p=>gradeTarget(p));
    target[0]=a.y;target[target.length-1]=b.y;
    for(let i=1;i<target.length-1;i++){
      const p=samples[i],start=clamp(p.s/45,0,1),end=clamp((length-p.s)/45,0,1);
      target[i]=target[i]*start*end+a.y*(1-start)+b.y*(1-end);
    }
    // Clamp intermediate elevations from both fixed endpoints.
    for(let i=1;i<target.length;i++){const d=(samples[i].s-samples[i-1].s)*.10;target[i]=clamp(target[i],target[i-1]-d,target[i-1]+d);}
    for(let i=target.length-2;i>=0;i--){const d=(samples[i+1].s-samples[i].s)*.10;target[i]=clamp(target[i],target[i+1]-d,target[i+1]+d);}
    samples.forEach((p,i)=>p.y=target[i]);
    const road={id:'road-'+(roads.length+1),a:a.id,b:b.id,kind:'local',name,residentialStreet:true,
      ...ROAD_TYPES.local,samples,length,markStart:0,markEnd:length};
    roads.push(road);a.roads.push(road);b.roads.push(road);
    a.radius=Math.max(a.radius,road.width/2+1);b.radius=Math.max(b.radius,road.width/2+1);
  };
  link(west,flores);link(flores,luz,[{x:490,z},{x:550,z:-88}]);
}
// Two parallel streets and three entrances into the existing local avenue.
function addSuburb(nodes,roads){
  const parent=roads.find(r=>r.id==='road-13'),{columns,rows}=SUBURB;
  const grid=rows.map((z,row)=>columns.map((x,col)=>{
    if(row===0&&col===3)return null;
    const id=nodes.length,s=x-parent.samples[0].x;
    const i=parent.samples.findIndex(p=>p.s>=s),a=parent.samples[Math.max(0,i-1)],b=parent.samples[i];
    const y=row===0?a.y+(b.y-a.y)*(s-a.s)/(b.s-a.s||1):gradeTarget({x,z});
    const node={id,x,z,y,roads:[],radius:4.6,infill:true,suburb:true};
    if(row===0)node.residentialJunction={road:parent,s};
    nodes.push(node);return node;
  }));
  const link=(a,b,name)=>{
    const samples=smoothSamples([a,b]),length=samples.at(-1).s;
    samples.forEach(p=>{const t=p.s/length;p.y=a.y+(b.y-a.y)*t;});
    const road={id:'road-'+(roads.length+1),a:a.id,b:b.id,kind:'local',name,suburb:true,
      ...ROAD_TYPES.local,samples,length,markStart:0,markEnd:length};
    roads.push(road);a.roads.push(road);b.roads.push(road);
  };
  for(let row=1;row<3;row++)for(let i=0;i<3;i++)
    link(grid[row][i],grid[row][i+1],['','Rua dos Jasmins','Rua das Acácias'][row]);
  for(let i=0;i<4;i++)for(let row=0;row<2;row++){
    if(!grid[row][i])continue;
    link(grid[row][i],grid[row+1][i],['Rua do Estaleiro','Rua das Oliveiras','Rua dos Sabiás','Rua da Vila'][i]);
  }
}
// Narrow hillside streets follow irregular contours and share their node
// elevations. The graded connectors climb gradually instead of cutting
// straight up the steepest part of the terrain.
function addHillside(nodes,roads){
  const tiers=[
    [[-610,-218,14],[-468,-224,15],[-290,-213,16],[-76,-225,15]],
    [[-592,-269,20],[-437,-276,22],[-266,-258,22],[-62,-277,21]],
    [[-558,-326,25],[-416,-330,29],[-247,-314,28],[-72,-328,26]]
  ];
  const grid=tiers.map(row=>row.map(([x,z,y])=>{
    const node={id:nodes.length,x,z,y,roads:[],radius:3.3,hill:true};
    nodes.push(node);return node;
  }));
  const link=(a,b,name,via)=>{
    const samples=smoothSamples([a,...via.map(([x,z])=>({x,z})),b]),length=samples.at(-1).s;
    for(const p of samples)p.y=a.y+(b.y-a.y)*p.s/length;
    const road={id:'road-'+(roads.length+1),a:a.id,b:b.id,kind:'neighborhood',name,hill:true,
      ...ROAD_TYPES.neighborhood,samples,length,markStart:0,markEnd:length};
    roads.push(road);a.roads.push(road);b.roads.push(road);
  };
  const curves=[
    [[[-560,-210],[-510,-232]],[[-410,-221],[-353,-205]],[[-225,-222],[-161,-233]]],
    [[[-545,-280],[-489,-266]],[[-382,-262],[-325,-250]],[[-201,-270],[-125,-285]]],
    [[[-513,-337],[-467,-322]],[[-365,-337],[-306,-314]],[[-185,-307],[-117,-319]]]
  ];
  for(let row=0;row<3;row++)for(let col=0;col<3;col++)
    link(grid[row][col],grid[row][col+1],['Rua da Pedreira','Rua do Cruzeiro','Rua do Mirante'][row],curves[row][col]);
  for(let row=0;row<2;row++)for(let col=0;col<4;col++){
    const a=grid[row][col],b=grid[row+1][col],bend=(row+col)%2?13:-13;
    link(a,b,['Ladeira da Serra','Ladeira do Sol','Rua das Andorinhas','Ladeira da Vista'][col],
      [[a.x+(b.x-a.x)*.33+bend,a.z+(b.z-a.z)*.36],[a.x+(b.x-a.x)*.68-bend*.55,a.z+(b.z-a.z)*.72]]);
  }
  const base= x=>nodes.find(n=>n.suburb&&n.x===x&&n.z===SUBURB.rows.at(-1));
  link(base(-443),grid[0][1],'Ladeira do Sol',[[-443,-190],[-452,-208]]);
  link(base(-116),grid[0][3],'Ladeira da Vista',[[-116,-190],[-94,-208]]);
}
// First playable section of Phase 2: the triangular district southeast of
// Praça da Luz. Independent curved blocks, with fixed junction elevations on
// the three existing roads. No modification of their station numbering.
function addJardimFlores(nodes,roads){
  const district='jardim-flores',flores=roads.find(r=>r.id==='road-2'),
    luz=roads.find(r=>r.id==='road-3'),enseadas=roads.find(r=>r.id==='road-14');
  const height=(road,s)=>{
    const i=road.samples.findIndex(p=>p.s>=s),a=road.samples[Math.max(0,i-1)],b=road.samples[Math.max(0,i)];
    return a.y+(b.y-a.y)*(s-a.s)/(b.s-a.s||1);
  };
  const node=(x,z,y,connection)=>{
    const n={id:nodes.length,x,z,y,roads:[],radius:4.6,phase2District:district};
    if(connection)n.residentialJunction=connection;
    nodes.push(n);return n;
  };
  const at=(road,s)=>{const p=pointAtRoad(road,s);return node(p.x,p.z,height(road,s),{road,s});};
  const rows=[
    [[131,-113],[309,-120],[520,-120]],
    [[142,-160],[319,-174],[459,-170]],
    [[134,-205],[277,-221],[411,-220]],
    [[144,-270],[254,-272],[353,-270]],
    [[130,-319],[228,-324],[299,-325]],
    [[141,-380],[241,-380]],
    [[133,-435],[197,-435]]
  ];
  const grid=rows.map(row=>row.map(([x,z])=>{
    const left=height(flores,-z),right=height(luz,luz.length*(1+z/600)),
      t=clamp((x-70)/(620*(1+z/600)),0,1),ref=left+(right-left)*t;
    return node(x,z,ref*.62+gradeTarget({x,z})*.38);
  }));
  const links=[];
  const link=(a,b,name,character,via=[])=>{
    const length=Math.hypot(b.x-a.x,b.z-a.z);
    if(!via.length&&length>32){
      const sign=(links.length%2?1:-1),bend=Math.min(7,length*.075)*sign;
      via=[{x:(a.x+b.x)/2-(b.z-a.z)/length*bend,z:(a.z+b.z)/2+(b.x-a.x)/length*bend}];
    }
    const samples=smoothSamples([a,...via,b]);
    links.push({a,b,name,character,samples,length:samples.at(-1).s});
  };
  const names=['Rua das Magnólias','Rua dos Hibiscos','Rua das Camélias','Rua das Hortênsias','Rua do Alecrim','Rua dos Lírios','Rua das Quaresmeiras'];
  const char=['misto','jardim','jardim','popular','popular','misto','popular'];
  for(let r=0;r<grid.length;r++)for(let c=1;c<grid[r].length;c++)link(grid[r][c-1],grid[r][c],names[r],char[r]);
  for(let r=1;r<grid.length;r++){
    link(grid[r-1][0],grid[r][0],'Rua das Paineiras',r>3?'popular':'misto');
    link(grid[r-1].at(-1),grid[r].at(-1),'Rua das Bromélias','misto');
  }
  for(const r of [1,3,4])link(grid[r-1][1],grid[r][1],r===1?'Rua do Manacá':'Rua das Violetas',char[r]);
  for(const [i,s] of [[0,61],[1,239],[2,449]])link(at(enseadas,s),grid[0][i],['Rua das Paineiras','Rua do Manacá','Rua das Bromélias'][i],'misto');
  link(at(flores,205),grid[2][0],names[2],'jardim');
  link(at(flores,395),grid[5][0],names[5],'popular');
  // Rua dos Hibiscos is an entry-only ramp. Join the adjacent outbound
  // lane tangentially (toward Orla), not the opposing carriageway.
  const mergeS=luz.length*(1-166/600)+22;
  const target=across(pointAtRoad(luz,mergeS),luz.width/2-luz.laneWidth/2);
  const rampStart=grid[1][2],rampEnd=node(target.x,target.z,height(luz,mergeS));
  rampEnd.merge=true;
  const tangent=pointAtRoad(luz,mergeS);
  const c1={x:rampStart.x+23,z:rampStart.z+1};
  const c2={x:target.x-tangent.tx*23,z:target.z-tangent.tz*23};
  const samples=Array.from({length:41},(_,i)=>{
    const t=i/40,u=1-t;
    return {x:u*u*u*rampStart.x+3*u*u*t*c1.x+3*u*t*t*c2.x+t*t*t*target.x,
      z:u*u*u*rampStart.z+3*u*u*t*c1.z+3*u*t*t*c2.z+t*t*t*target.z};
  });
  let rs=0;
  for(let i=0;i<samples.length;i++){
    if(i)rs+=distance(samples[i-1],samples[i]);
    const a=samples[Math.max(0,i-1)],b=samples[Math.min(samples.length-1,i+1)];
    Object.assign(samples[i],{s:rs,...norm(b.x-a.x,b.z-a.z)});
  }
  Object.assign(samples.at(-1),{tx:tangent.tx,tz:tangent.tz});
  links.push({a:rampStart,b:rampEnd,name:names[1],character:'misto',samples,length:rs,entranceRamp:true,
    to:{roadId:luz.id,s:mergeS,dir:1}});
  link(grid[4][2],at(luz,luz.length*(1-319/600)),names[4],'popular');
  // Limit grades jointly while keeping every connection to an avenue exact.
  for(let pass=0;pass<30;pass++)for(const {a,b,length} of links){
    const d=b.y-a.y,excess=Math.abs(d)-length*.105;
    if(excess<=0)continue;
    const sign=Math.sign(d),fixedA=!!a.residentialJunction||a.merge,fixedB=!!b.residentialJunction||b.merge;
    if(!fixedA)a.y+=sign*excess*(fixedB?1:.5);
    if(!fixedB)b.y-=sign*excess*(fixedA?1:.5);
  }
  for(const [i,{a,b,name,character,samples,length,entranceRamp,to}] of links.entries()){
    for(const p of samples){const t=p.s/length,f=.65*t+.35*t*t*(3-2*t);p.y=a.y+(b.y-a.y)*f;}
    const road={id:'phase2-jardim-'+i,a:a.id,b:b.id,kind:entranceRamp?'slip':'local',name,phase2District:district,character,
      ...(entranceRamp?{...ROAD_TYPES.slip,oneWay:true,entranceRamp:true,to}:ROAD_TYPES.local),samples,length,markStart:0,markEnd:length};
    roads.push(road);a.roads.push(road);b.roads.push(road);
  }
}

// Short residential spurs reuse the wide block interiors instead of leaving
// exposed strips of grass behind the hillside rows. Original street IDs and
// elevations remain intact, including the Jardim das Flores graph.
function addMiranteInfill(nodes,roads){
  const spurs=[
    ['road-38',34,'Travessa das Goiabeiras',[[-469,-249],[-490,-249],[-511,-246],[-539,-242],[-565,-240]],2],
    ['road-41',35,'Travessa da Capela',[[-551,-298],[-531,-302],[-508,-305],[-486,-303],[-462,-301]],2],
    ['road-39',30,'Travessa do Ipê',[[-301,-234],[-321,-231],[-338,-230]],-1],
    ['road-43',35,'Travessa do Alto',[[-273,-287],[-290,-284],[-311,-282],[-340,-286],[-370,-291],[-397,-295]],3],
    ['road-40',32,'Travessa das Mangueiras',[[-86,-249],[-111,-253],[-143,-250],[-169,-247],[-193,-245],[-217,-244]],3],
    ['mirante-infill-0',52,'Viela das Goiabeiras',[[-523,-256],[-545,-258],[-566,-258]],1.5]
  ];
  for(const [index,[id,s,name,via,rise]] of spurs.entries()){
    const parent=roads.find(r=>r.id===id),p=pointAtRoad(parent,s);
    const i=parent.samples.findIndex(q=>q.s>=s),u=parent.samples[i-1],v=parent.samples[i];
    const y=u.y+(v.y-u.y)*(s-u.s)/(v.s-u.s);
    const a={id:nodes.length,x:p.x,z:p.z,y,roads:[],radius:4.2,hill:true,hillInfill:true,residentialJunction:{road:parent,s}};
    const [x,z]=via.at(-1),b={id:nodes.length+1,x,z,y:y+rise,roads:[],radius:3.3,hill:true,hillInfill:true,culdesac:true};
    nodes.push(a,b);
    const samples=smoothSamples([a,...via.slice(0,-1).map(([x,z])=>({x,z})),b]),length=samples.at(-1).s;
    for(const q of samples){const t=q.s/length;q.y=y+rise*t*t*(3-2*t);}
    const road={id:'mirante-infill-'+index,a:a.id,b:b.id,kind:'neighborhood',name,hill:true,hillInfill:true,
      ...ROAD_TYPES.neighborhood,samples,length,markStart:0,markEnd:length};
    roads.push(road);a.roads.push(road);b.roads.push(road);
  }
}

// Encosta do Mirante: the next built sector from the approved concept.
// Three staggered contours follow the northern slope; four streets climb
// out of the old Mirante and a longer descent reaches Avenida das Flores.
function addEncostaMirante(nodes,roads){
  const district='encosta-mirante',flores=roads.find(r=>r.id==='road-2');
  const node=(x,z,y,connection=null)=>{
    const n={id:nodes.length,x,z,y,roads:[],radius:3.8,phase2District:district};
    if(connection)n.residentialJunction=connection;
    nodes.push(n);return n;
  };
  const rows=[
    [[-581,-374,22],[-439,-376,27],[-292,-367,31],[-137,-366,28],[22,-353,17]],
    [[-567,-421,16],[-427,-425,20],[-272,-419,22],[-104,-408,23],[24,-409,13]],
    [[-468,-464,13],[-318,-464,15],[-175,-460,17],[-36,-463,15],[22,-472,10]]
  ];
  const grid=rows.map(row=>row.map(([x,z,y])=>node(x,z,y)));
  const links=[];
  const link=(a,b,name,character='popular',via=[],wide=false)=>{
    const d=distance(a,b);
    if(!via.length&&d>30){
      const bend=Math.min(7,d*.075)*(links.length%2?1:-1);
      via=[{x:(a.x+b.x)/2-(b.z-a.z)*bend/d,z:(a.z+b.z)/2+(b.x-a.x)*bend/d}];
    }
    const samples=smoothSamples([a,...via,b]);
    links.push({a,b,name,character,samples,length:samples.at(-1).s,wide});
  };
  const names=['Rua das Amoreiras','Rua da Mina','Rua dos Cedros'];
  for(let r=0;r<grid.length;r++)for(let c=1;c<grid[r].length;c++)
    link(grid[r][c-1],grid[r][c],names[r],r===1?'misto':'popular',[],r===1);
  for(let c=0;c<4;c++){
    const parent=nodes[32+c];
    link(parent,grid[0][c],['Ladeira da Nascente','Ladeira do Alecrim','Ladeira da Amoreira','Ladeira das Pedras'][c]);
  }
  for(const c of [0,1,2,3,4])link(grid[0][c],grid[1][c],['Rua da Bica','Rua do Cedrinho','Rua da Amoreira','Travessa das Flores','Rua das Sibipirunas'][c]);
  for(const [a,b,name] of [[0,0,'Ladeira da Bica'],[1,1,'Rua do Cedrinho'],[2,2,'Rua do Horizonte'],[3,3,'Rua do Bosque'],[4,4,'Rua das Sibipirunas']])
    link(grid[1][a],grid[2][b],name);
  // Existing station and grade are untouched. The new avenue crossing is
  // separated from the Jardim access farther south.
  const s=475,p=pointAtRoad(flores,s);
  const k=flores.samples.findIndex(q=>q.s>=s),a=flores.samples[k-1],b=flores.samples[k];
  const join=node(p.x,p.z,a.y+(b.y-a.y)*(s-a.s)/(b.s-a.s),{road:flores,s});
  link(grid[2][4],join,'Rua dos Cedros','misto',[{x:47,z:-475}],true);
  // Constraint relaxation keeps old nodes fixed and avoids abrupt slopes.
  for(let pass=0;pass<30;pass++)for(const {a,b,length} of links){
    const d=b.y-a.y,excess=Math.abs(d)-length*.108;if(excess<=0)continue;
    const sign=Math.sign(d),fa=a.phase2District!==district||a.residentialJunction,fb=b.phase2District!==district||b.residentialJunction;
    if(!fa)a.y+=sign*excess*(fb?1:.5);
    if(!fb)b.y-=sign*excess*(fa?1:.5);
  }
  for(const [i,{a,b,name,character,samples,length,wide}] of links.entries()){
    for(const p of samples){const t=p.s/length;p.y=a.y+(b.y-a.y)*(.72*t+.28*t*t*(3-2*t));}
    const kind=wide?'local':'neighborhood';
    const road={id:'phase2-encosta-'+i,a:a.id,b:b.id,kind,name,phase2District:district,encosta:true,character,
      ...ROAD_TYPES[kind],...(wide?{}:{width:5.4,sidewalk:1.65}),samples,length,markStart:0,markEnd:length};
    roads.push(road);a.roads.push(road);b.roads.push(road);
  }
}

export function createOfficialBasePaths(){
  const {nodes,edges}=coastalGraph();
  const roads=edges.map((e,i)=>{
    const kind=e.kind,type=ROAD_TYPES[kind];
    const samples=smoothSamples(e.points);
    const road={id:'road-'+i,a:e.a,b:e.b,kind,name:e.name,...type,samples,length:samples.at(-1).s,markStart:0,markEnd:samples.at(-1).s};
    for(const ni of [e.a,e.b]){nodes[ni].roads.push(road);nodes[ni].radius=Math.max(nodes[ni].radius,road.width/2+1.0);}
    return road;
  });
  gradeProfiles(roads,nodes);
  // The former slip lane is replaced by the five-arm roundabout.
  nodes[3].roundabout=LUZ_ROUNDABOUT;
  addResidentialStreet(nodes,roads);
  addSuburb(nodes,roads);
  addHillside(nodes,roads);
  addJardimFlores(nodes,roads);
  addMiranteInfill(nodes,roads);
  addEncostaMirante(nodes,roads);
  return {nodes,roads};
}
export function createOfficialNetwork(){
  const {nodes,roads}=createOfficialBasePaths(),parents=roads;
  const profileIndex=new Map(),profileCache=new Map();
  const asphalt=new Map(),sidewalk=new Map(),segments=new Map(),paint=new Map(),signalIndex=new Map(),lampIndex=new Map(),bridgeIndex=new Map(),stopIndex=new Map();
  for(const road of roads){
    const half=road.width/2,outer=half+road.sidewalk;
    for(let i=1;i<road.samples.length;i++){
      let a=road.samples[i-1],b=road.samples[i];
      const margin=outer+58;
      const bounds=[{x:Math.min(a.x,b.x)-margin,z:Math.min(a.z,b.z)-margin},{x:Math.max(a.x,b.x)+margin,z:Math.max(a.z,b.z)+margin}];
      put(profileIndex,{road,a,b},bounds);
      const nearPlaza=road.a===3||road.b===3;
      if(nearPlaza){
        const start=road.a===3,cut=start?LUZ_ROUNDABOUT.trim:road.length-LUZ_ROUNDABOUT.trim;
        if(start&&b.s<=cut||!start&&a.s>=cut)continue;
        if(start&&a.s<cut||!start&&b.s>cut){
          const p=pointAtRoad(road,cut),t=(cut-a.s)/(b.s-a.s||1);
          p.y=a.y+(b.y-a.y)*t;
          if(start)a=p;else b=p;
        }
      }
      // Avenues retain their regular parallel curbs right up to the ring.
      // The circle itself supplies the turning space, not a broad funnel.
      const piece=section(a,b,-half,half,road.id),walk=section(a,b,-outer,road.kind==='collector'?half+PROMENADE:outer,'sidewalk');
      // The diagonal must terminate at the seafront edge of the through
      // road, not protrude into the uninterrupted beach promenade.
      if(road.id==='road-3'&&piece&&b.z> -20){
        const edge=ROAD_TYPES.collector.width/2;
        piece.polygon=intersectConvex(piece.polygon,[{x:-HALF_MAP,z:-1000},{x:HALF_MAP,z:-1000},{x:HALF_MAP,z:edge},{x:-HALF_MAP,z:edge}]);
      }
      if(piece?.polygon.length)put(asphalt,piece);
      if(walk){
        put(sidewalk,walk);
        put(segments,{road,a,b,polygon:walk.polygon},walk.polygon);
        const m=lerp(a,b,.5);
        if(officialTerrainHeight(m.x,m.z)<SEA_LEVEL+.5){
          const span={road,a,b,polygon:walk.polygon};
          // A single owner chunk for props avoids duplicates at chunk edges.
          putPoint(bridgeIndex,{...span,x:m.x,z:m.z});
        }
      }
    }
  }
  for(const node of nodes){
    if(node.merge||node.roundabout)continue;
    if(node.residentialJunction||node.roads.length>1){
      for(const entry of cornerFans(node,false))put(asphalt,entry);
      for(const entry of cornerFans(node,true))put(sidewalk,entry);
      continue;
    }
    if(!node.roads.length)continue;
    // Terminal return: straight compact cap instead of a circular bulb.
    const road=node.roads[0],start=road.a===node.id,p=start?road.samples[0]:road.samples.at(-1);
    const sign=start?-1:1,tx=p.tx*sign,tz=p.tz*sign;
    const cap=(left,right,extension,id)=>{
      const a={x:node.x,z:node.z,tx,tz},b={x:a.x+tx*extension,z:a.z+tz*extension,tx,tz};
      return section(a,b,-left,right,id);
    };
    const half=road.width/2,outer=half+road.sidewalk,beach=road.kind==='collector'?half+PROMENADE:outer;
    put(asphalt,cap(half,half,3,'node-'+node.id));
    put(sidewalk,cap(start?beach:outer,start?outer:beach,3+road.sidewalk,'sidewalk'));
  }
  const approaches=[],plans=[],crossings=new Map(),midblockCrossings=[];
  const [west,east,inland,,northwest,tip]=roads;
  // Annular road with an independent central refuge and outer sidewalk.
  const ring=(index,inner,outer,id,start=0,end=Math.PI*2)=>{
    for(const polygon of ringParts(inner,outer,start,end))put(index,{roadId:id,polygon});
  };
  ring(asphalt,LUZ_ROUNDABOUT.inner,LUZ_ROUNDABOUT.outer,'plaza-ring');
  ring(sidewalk,LUZ_ROUNDABOUT.outer,LUZ_ROUNDABOUT.outer+4,'sidewalk');
  ring(sidewalk,LUZ_ROUNDABOUT.inner-2,LUZ_ROUNDABOUT.inner,'sidewalk');
  ring(paint,LUZ_ROUNDABOUT.inner+.13,LUZ_ROUNDABOUT.inner+.25,'plaza-ring-line');
  for(const radius of [28,32])for(let a=0;a<Math.PI*2;a+=.22)
    ring(paint,radius-.07,radius+.07,'plaza-ring-line',a,Math.min(a+.125,Math.PI*2));
  const plazaNode=nodes[3];
  for(let a=0;a<Math.PI*2;a+=.035){
    const angle=a+.0175,r=LUZ_ROUNDABOUT.outer-.18;
    const x=plazaNode.x+Math.cos(angle)*r,z=plazaNode.z+Math.sin(angle)*r;
    if(covered(asphalt,x,z,'plaza-ring'))continue;
    ring(paint,LUZ_ROUNDABOUT.outer-.25,LUZ_ROUNDABOUT.outer-.13,'plaza-ring-line',a,Math.min(a+.035,Math.PI*2));
  }
  for(const road of plazaNode.roads){
    const start=road.a===3,station=d=>start?d:road.length-d;
    const d=LUZ_ROUNDABOUT.approach;
    if(start)road.markStart=d;else road.markEnd=road.length-d;
    // Yield teeth facing incoming traffic; zebra is set back from the merge.
    const half=road.width/2,inner=road.kind==='avenue'?ISLAND+.15:.2;
    const p=pointAtRoad(road,station(d)),dir=start?-1:1;
    for(let margin=.8;margin<road.sidewalk;margin+=.35){
      const q=across(p,dir*(half+margin));
      if(covered(sidewalk,q.x,q.z)&&!covered(asphalt,q.x,q.z)){
        putPoint(stopIndex,{...q,tx:p.tx*dir,tz:p.tz*dir,roadId:road.id,s:p.s,kind:'yield'});break;
      }
    }
    for(let o=inner+.3;o<half-.2;o+=1.05){
      const center=across(p,dir*o),tip={x:center.x+p.tx*dir*.72,z:center.z+p.tz*dir*.72};
      const tangent={...center,tx:p.tx,tz:p.tz};
      const polygon=[across(tangent,-.36),across(tangent,.36),tip];
      if(polygonArea(polygon)<0)polygon.reverse();
      put(paint,{roadId:'plaza-yield',polygon});
    }
    const s=station(d+9),cross=pointAtRoad(road,s);
    for(let o=-half+.35;o<half-.35;o+=.82){
      if(road.kind==='avenue'&&o<ISLAND&&o+.42>-ISLAND)continue;
      for(const stripe of band(road,s-1.5,s+1.5,o,Math.min(o+.42,half-.2)))put(paint,stripe);
    }
    for(const side of [-1,1])addCurbCut(crossings,across(cross,side*(half+road.sidewalk/2)),cross,1.5,road.sidewalk/2+.65);
  }
  // The three unfinished endpoints are real two-way turning bays.
  // Stop longitudinal paint before the manoeuvre zone; no new street or
  // artificial teleport is needed. The existing rounded asphalt cap stays.
  const turnarounds=[];
  for(const node of nodes){
    if(node.merge||node.residentialJunction||node.roads.length!==1)continue;
    const road=node.roads[0];if(road.oneWay)continue;
    const atStart=road.a===node.id,approach=Math.min(node.culdesac?5:13,road.length*.30);
    const station=atStart?approach:road.length-approach;
    if(atStart)road.markStart=Math.max(road.markStart,station);
    else road.markEnd=Math.min(road.markEnd,station);
    if(node.culdesac)continue; // reverse manually in a narrow residential dead end
    node.turnaround=true;
    turnarounds.push({nodeId:node.id,roadId:road.id,station,atStart});
  }
  northwest.markStart=16;
  // Praça da Luz: apenas travessias transversais nas aproximações.
  west.markStart=13;tip.markEnd=Math.min(tip.markEnd,tip.length-13);
  inland.markEnd=Math.min(inland.markEnd,LENGTH-LUZ_ROUNDABOUT.approach);
  // Travessias avulsas: controles escolhidos por localização, não aleatórios.
  // Os dois sentidos de um mesmo farol compartilham a mesma fase.
  function midblockCrossing(road,s,requested){
    const id='crosswalk:'+road.id+':'+s,half=road.width/2;
    const crossing={id,road,roadId:road.id,s,control:'plain'};
    midblockCrossings.push(crossing);
    if(requested==='plain'||s<road.markStart+20||s>road.markEnd-20)return;
    const clear=offset=>checkClear(asphalt,road,s+offset);
    if(![-9,-5,0,5,9].every(clear))return;
    if(requested==='hump'){
      // Uma única lombada próxima (6 m), mantendo a zebra legível.
      crossing.control='hump';crossing.humpS=s-6;
      return;
    }
    const positions=[];
    for(const dir of [1,-1]){
      const stopS=s-dir*3.1,p=pointAtRoad(road,stopS);
      let signal=null;
      for(let margin=.8;margin<=road.sidewalk+1;margin+=.4){
        const q=across(p,dir*(half+margin));
        if(!covered(asphalt,q.x,q.z)){signal={...q,ox:-p.tx*dir,oz:-p.tz*dir};break;}
      }
      if(!signal)return;
      positions.push({dir,stopS,signal});
    }
    const group=id+':vehicles';
    const plan={id,groups:[group,id+':pedestrians'],offset:Math.round(s/9)%48,midblock:true};
    crossing.control='signal';crossing.plan=plan;crossing.group=group;crossing.approaches=positions;
    plans.push(plan);
    for(const {dir,stopS,signal} of positions){
      const laneWidth=road.laneWidth??road.width/(2*road.lanes);
      const inner=half-road.lanes*laneWidth;
      for(const e of band(road,stopS-.11,stopS+.11,
        dir>0?inner+.12:-half+.22,dir>0?half-.22:-inner-.12))put(paint,e);
      putPoint(signalIndex,{...signal,nodeId:id,groupId:group});
    }
  }
  for(const s of breaks){
    if(nodes.some(n=>n.residentialJunction?.road===inland&&Math.abs(n.residentialJunction.s-s)<20))continue;
    const p=pointAtRoad(inland,s);
    for(const side of [-1,1])
      addCurbCut(crossings,across(p,side*(inland.width/2+1.5)),p,1.8,2.2);
    for(let offset=-9;offset<9;offset+=.85)
      for(const stripe of band(inland,s-1.6,s+1.6,offset,offset+.43))put(paint,stripe);
    midblockCrossing(inland,s,s===205?'signal':s===395?'hump':'plain');
  }
  for(let x=-700;x<=700;x+=140){
    if(Math.abs(x-EAST)<48)continue;
    const boulevard=x<AXIS?west:east,half=boulevard.width/2;
    const p=pointAtRoad(boulevard,x<AXIS?x+END:x-AXIS);
    for(const side of [-1,1]){
      const q=across(p,side*(half+1.5));
      addCurbCut(crossings,q,p,1.8,2.2);
    }
    for(let z=-6.3;z<6.3;z+=.85)
      for(const stripe of band(boulevard,p.s-1.6,p.s+1.6,z,z+.43))put(paint,stripe);
    midblockCrossing(boulevard,p.s,[-420,280].includes(x)?'signal':[-140,560].includes(x)?'hump':'plain');
  }
  // Travessias nas avenidas mais longas. Estações escolhidas por trecho,
  // espaçadas entre si e afastadas das praças, pontes e confluências.
  const avenueCrossings=[
    [3,230,'signal'],[3,470,'hump'],[3,660,'signal'],
    [4,150,'hump'],[4,305,'signal'],
    [6,160,'hump'],[6,300,'signal'],
    [7,155,'signal'],[7,365,'hump'],
    [9,190,'hump'],[9,420,'signal'],[9,650,'plain'],
    [10,190,'signal'],[10,390,'hump'],[10,600,'plain'],
    [11,100,'signal'],
  ];
  function safeAvenueCrossing(road,s){
    if(roads.some(r=>r.entranceRamp&&r.to.roadId===road.id&&Math.abs(r.to.s-s)<60))return false;
    if(s<Math.max(70,road.markStart+50)||s>Math.min(road.length-70,road.markEnd-50))return false;
    const a=pointAtRoad(road,s-15),b=pointAtRoad(road,s+15);
    if(a.tx*b.tx+a.tz*b.tz<.985)return false;
    for(const off of [-30,-15,-6,0,6,15,30]){
      if(!checkClear(asphalt,road,s+off))return false;
      const p=pointAtRoad(road,s+off);
      for(const side of [-1,0,1]){
        const q=across(p,side*(road.width/2+1.2));
        if(!isOfficialLand(q.x,q.z)||coastDistance(q.x,q.z)<6||covered(asphalt,q.x,q.z,road.id))return false;
      }
    }
    const profile={profileIndex,profileCache};
    return Math.abs(officialRoadBase(a.x,a.z,profile)-officialRoadBase(b.x,b.z,profile))/30<.08;
  }
  for(const [index,station,control] of avenueCrossings){
    const road=roads[index];
    // Deterministic small adjustment if a future map change moves a curb.
    const s=[0,10,-10,20,-20,30,-30].map(d=>station+d).find(s=>safeAvenueCrossing(road,s));
    if(s===undefined)continue;
    const p=pointAtRoad(road,s),half=road.width/2;
    for(const side of [-1,1]){
      const q=across(p,side*(half+road.sidewalk/2));
      addCurbCut(crossings,q,p,1.8,road.sidewalk/2+.65);
    }
    const span=road.width-.5,n=Math.floor(span/.75),pitch=span/n;
    for(let i=0;i<n;i++){
      const left=-span/2+i*pitch+.18;
      for(const stripe of band(road,s-1.6,s+1.6,left,left+pitch*.55))put(paint,stripe);
    }
    (road.crosswalkStations??=[]).push(s);
    midblockCrossing(road,s,control);
  }
  for(const node of nodes){
    if(node.roundabout||node.residentialJunction||node.roads.length<3||node.roads.some(r=>r.kind==='neighborhood'))continue;
    const signalized=(!node.infill&&!node.phase2District)||node.roads.some(r=>r.kind==='avenue');
    const atNode=[];
    for(const road of node.roads){
      if(road.entranceRamp){road.markStart=Math.max(road.markStart,node.radius+1);continue;}
      const dir=road.a===node.id?1:-1;
      const sAt=d=>dir>0?d:road.length-d;
      const max=Math.min(65,road.length*.44);
      let d=node.id===3?35:node.radius+3.3;
      // A crosswalk belongs beyond the junction and on its own road only.
      while(d+3.5<max&&![-1.5,0,1.5,3.5].every(off=>checkClear(asphalt,road,sAt(d+off))))d+=2;
      if(d+3.5>=max)continue;
      const crossing=pointAtRoad(road,sAt(d));
      for(const side of [-1,1]){
        const q=across(crossing,side*(road.width/2+road.sidewalk/2));
        addCurbCut(crossings,q,crossing,1.5,road.sidewalk/2+.65);
      }
      const from=sAt(d-1.5),to=sAt(d+1.5),start=Math.min(from,to),end=Math.max(from,to);
      const half=road.width/2,span=road.width-.5,n=Math.max(3,Math.floor(span/.68)),pitch=span/n;
      for(let i=0;i<n;i++){
        const left=-span/2+i*pitch+.18;
        for(const e of band(road,start,end,left,left+pitch*.55))put(paint,e);
      }
      const a=sAt(d+2.7),b=sAt(d+2.92);
      // Stop line across incoming half only.
      for(const e of band(road,Math.min(a,b),Math.max(a,b),dir>0?-half+.22:.18,dir>0?-.18:half-.22))put(paint,e);
      if(dir>0)road.markStart=Math.max(road.markStart,d+3.4);
      else road.markEnd=Math.min(road.markEnd,road.length-d-3.4);
      const p=pointAtRoad(road,sAt(d+2.4)),ox=p.tx*dir,oz=p.tz*dir;
      let signal=null;
      for(let m=.8;signalized&&m<=road.sidewalk+1;m+=.4){
        const x=p.x+oz*(half+m),z=p.z-ox*(half+m);
        if(!covered(asphalt,x,z)){signal={x,z,ox,oz};break;}
      }
      const approach={id:node.id+':'+road.id,nodeId:node.id,road,ox,oz,signal};
      atNode.push(approach);approaches.push(approach);
    }
    const groups=signalized?groupApproaches(atNode).map((items,i)=>{
      const id=node.id+':phase-'+i;
      for(const item of items){item.groupId=id;if(item.signal)putPoint(signalIndex,{...item.signal,nodeId:node.id,groupId:id});}
      return id;
    }):[];
    if(node.id===3)groups.push("plaza-pedestrians");
    if(groups.length)plans.push({id:node.id,groups,offset:node.id*6});
  }
  // Signalized junctions on the existing avenues, with independent
  // approach stations for both directions of the uninterrupted parent.
  const trafficJunctions=[];
  for(const node of nodes.filter(n=>n.residentialJunction)){
    const {road:main,s}=node.residentialJunction;
    if(node.hillInfill){
      // Unsignalized residential T junctions; traffic lane stations
      // lie outside the radius of the corner fan, without avenue markings.
      let gap=6;
      while(gap<13&&![1,-1].every(dir=>checkClear(asphalt,main,s-dir*gap)))gap++;
      (main.junctionGaps??=[]).push([s-gap,s+gap]);
      trafficJunctions.push({nodeId:node.id,roadId:main.id,s,gap});
      for(const road of node.roads){let d=6;while(d<13&&!checkClear(asphalt,road,d))d++;road.markStart=d;}
      continue;
    }
    const minor=node.suburb||!!node.phase2District&&main.kind==='local';
    let gap=Math.max(minor?10:13,main.width/2+4);
    // Keep the entire zebra beyond the actual corner geometry, including
    // the long inside corner where the local road meets the diagonal.
    while(gap<40&&![1,-1].every(dir=>[0,2.5,5.1].every(d=>
      checkClear(asphalt,main,s-dir*(gap-d)))))gap+=1;
    (main.junctionGaps??=[]).push([s-gap,s+gap]);
    trafficJunctions.push({nodeId:node.id,roadId:main.id,s,gap});
    const arms=[{road:main,dir:1,stop:s-gap,group:'main'},{road:main,dir:-1,stop:s+gap,group:'main'}];
    for(const road of node.roads.filter(r=>r.residentialStreet||r.suburb||r.phase2District)){
      const start=road.a===node.id,dir=start?-1:1;
      let d=main.width/2+(minor?6:10);
      const station=distance=>start?distance:road.length-distance;
      while(d<40&&![0,2.5,5.1].every(off=>checkClear(asphalt,road,station(d-off))))d+=1;
      const stop=station(d);
      if(start)road.markStart=Math.max(road.markStart,stop);else road.markEnd=Math.min(road.markEnd,stop);
      arms.push({road,dir,stop,group:'local'});
    }
    const groups=['main','local'].map(g=>node.id+':'+g);
    if(!minor)plans.push({id:node.id,groups,offset:node.id*6});
    for(const {road,dir,stop,group} of arms){
      const p=pointAtRoad(road,stop),half=road.width/2,groupId=node.id+':'+group;
      const line=stop+dir*1.2,inner=road.kind==='avenue'?ISLAND+.15:.15;
      for(const e of band(road,line-.13,line+.13,dir===1?inner:-half+.15,dir===1?half-.15:-inner))put(paint,e);
      // A zebra on each road, never through the median garden.
      const cross=stop+dir*3.8;
      for(let offset=-half+.4;offset<half-.4;offset+=.75){
        if(road.kind==='avenue'&&offset<ISLAND&&offset+.4>-ISLAND)continue;
        for(const e of band(road,cross-1.3,cross+1.3,offset,Math.min(offset+.4,half-.15)))put(paint,e);}
      const cp=pointAtRoad(road,cross);
      for(const side of [-1,1])addCurbCut(crossings,across(cp,side*(half+road.sidewalk/2)),cp,1.5,road.sidewalk/2+.65);
      let signal;
      for(let m=.7;!minor&&m<road.sidewalk+1;m+=.4){
        const q=across(p,dir*(half+m));
        // As lentes apontam contra o sentido de circulação, para o motorista.
        if(!covered(asphalt,q.x,q.z)){signal={...q,ox:-p.tx*dir,oz:-p.tz*dir};break;}
      }
      approaches.push({id:node.id+':'+road.id+':'+dir,nodeId:node.id,road,dir,groupId:minor?null:groupId,signal});
      if(signal)putPoint(signalIndex,{...signal,nodeId:node.id,groupId});
    }
  }
  // A U-shaped stripe made of convex quads and one arrowhead. The
  // arrow and exact turning entries are derived from the same stations.
  function returnArrow(road,station,dir,index){
    const p=pointAtRoad(road,station-dir*6),laneWidth=road.laneWidth??road.width/(2*road.lanes);
    const c=across(p,dir*(road.width/2-(road.lanes-index-.5)*laneWidth)),tx=p.tx*dir,tz=p.tz*dir;
    const at=(u,v)=>({x:c.x+tx*u-tz*v,z:c.z+tz*u+tx*v});
    const mark=coords=>{
      const polygon=coords.map(([u,v])=>at(u,v));
      if(polygonArea(polygon)<0)polygon.reverse();
      put(paint,{roadId:'turnaround:'+road.id,polygon});
    };
    mark([[-1.65,.41],[.35,.41],[.35,.59],[-1.65,.59]]);
    for(let i=0;i<12;i++){
      const a=Math.PI*i/12,b=Math.PI*(i+1)/12;
      const arc=(t,r)=>[.35+Math.sin(t)*r,Math.cos(t)*r];
      mark([arc(a,.41),arc(b,.41),arc(b,.59),arc(a,.59)]);
    }
    mark([[-.30,-.59],[.35,-.59],[.35,-.41],[-.30,-.41]]);
    mark([[-.92,-.50],[-.19,-.90],[-.19,-.10]]);
  }
  for(const entry of turnarounds){
    const road=roads.find(r=>r.id===entry.roadId),dir=entry.atStart?-1:1;
    for(let i=0;i<road.lanes;i++)returnArrow(road,entry.station,dir,i);
  }
  const medianTurnarounds=medianReturns.map(({s,half},i)=>({
    id:'median-return-'+i,roadId:inland.id,s,half,stations:[{dir:1,s:s-6},{dir:-1,s:s+6}]
  }));
  for(const entry of medianTurnarounds)for(const approach of entry.stations)returnArrow(inland,approach.s,approach.dir,0);
  for(const road of roads)if(road.oneWay)slipMarkings(road,asphalt,paint,crossings,stopIndex);
  // Do not let ordinary lane markings enter junction caps even when there
  // is too little room for a zebra crossing.
  for(const road of roads){
    if(nodes[road.a].roads.length>1)road.markStart=Math.max(road.markStart,nodes[road.a].radius+1);
    if(nodes[road.b].roads.length>1)road.markEnd=Math.min(road.markEnd,road.length-nodes[road.b].radius-1);
    const interval=road.kind==='avenue'?27:35;
    for(let s=Math.max(12,road.markStart+8);s<Math.min(road.length-10,road.markEnd-7);s+=interval){
      const p=pointAtRoad(road,s);
      if(road.kind==='avenue' ? breaks.some(d=>Math.abs(d-s)<3) : road.kind==='collector'&&Math.abs(p.x-140*Math.round(p.x/140))<2.5)continue;
      for(const side of [-1,1]){
        if(road.lanes===1&&side<0)continue;
        const q=across(p,side*(road.width/2+(road.kind==='avenue'?1.15:road.sidewalk*.65)));
        if(!covered(asphalt,q.x,q.z)&&officialTerrainHeight(q.x,q.z)>SEA_LEVEL+.7)
          putPoint(lampIndex,{...q,tx:p.tx,tz:p.tz,side});
      }
    }
  }
  const network={beachfront:true,roundabout:LUZ_ROUNDABOUT,trafficJunctions,crossings,garages:new Map(),nodes,roads,parents,profileIndex,profileCache,asphalt,sidewalk,segments,paint,approaches,plans,signalIndex,lampIndex,bridgeIndex,stopIndex,turnarounds,medianTurnarounds,midblockCrossings};
  installResidentialHumps(network);installSpeedSigns(network);
  // Pedestrian passages use the same surface and terrain grids as sidewalks,
  // but never participate in the vehicular graph, signs or automatic spawns.
  const passages=[
    {id:'mirante-viela-sol',name:'Viela do Sol',width:2.15,homes:true,points:[
      [-445.6,-240.6,17.65],[-438,-241,18.15],[-427,-239.2,18.7],[-415,-235.8,19.5],
      [-402,-232.4,20.1],[-391,-230,20.4],[-380,-227.4,20.1],[-367,-224.4,19.4],
      [-354,-222.9,18.8],[-345,-222.9,18.2],[-337.5,-227.0,18.02]
    ]},
    {id:'mirante-viela-alto',name:'Viela do Alto',width:1.85,homes:true,points:[
      [-388.8,-297.4,28.04],[-391.5,-304.2,27.9],[-398.0,-308.0,27.6],
      [-407.0,-310.5,27.2],[-417.0,-311.6,26.88]
    ]},
    {id:'mirante-viela-quadra',name:'Viela da Quadra',width:1.85,homes:false,points:[
      [-338.8,-233.15,18.1],[-344.5,-235.2,19.0],[-351,-235.9,20.1],[-357.77,-235.98,21.4],
      [-360.50,-236.58,22.12]
    ]}
  ];
  // Two short pedestrian links cut through the wide Encosta blocks.
  // Connect to the actual sidewalks, not the centers of motor lanes.
  const curbAtX=(id,x,side)=>{
    const road=roads.find(r=>r.id===id);
    if(!road)return null;
    let best=null;
    for(const p of road.samples)if(!best||Math.abs(p.x-x)<Math.abs(best.x-x))best=p;
    const p=across(best,side*(road.width/2+.65));
    return [p.x,p.z,best.y];
  };
  for(const [i,a,b,x1,x2] of [[0,'phase2-encosta-1','phase2-encosta-5',-371,-386],[1,'phase2-encosta-6','phase2-encosta-9',-225,-212]]){
    const start=curbAtX(a,x1,-1),end=curbAtX(b,x2,1);
    if(!start||!end)continue;
    const middle=[(start[0]+end[0])/2+3,(start[1]+end[1])/2,(start[2]+end[2])/2];
    passages.push({id:'phase2-encosta-viela-'+i,name:['Viela das Amoreiras','Viela do Bosque'][i],width:2.1,homes:true,encosta:true,phase2District:'encosta-mirante',points:[start,middle,end]});
  }
  network.pedestrianWays=[];
  for(const way of passages){
    const samples=smoothSamples(way.points.map(([x,z])=>({x,z}))),length=samples.at(-1).s;
    // Project each sample onto its closest authored height segment.
    for(const p of samples){
      let best=Infinity;
      for(let i=1;i<way.points.length;i++){
        const [x,z,y]=way.points[i-1],[u,v,h]=way.points[i],dx=u-x,dz=v-z;
        const t=clamp(((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz),0,1);
        const d=Math.hypot(p.x-x-t*dx,p.z-z-t*dz);
        if(d<best){best=d;p.y=y+(h-y)*t;}
      }
    }
    const a={id:nodes.length,...samples[0],roads:[],pedestrian:true},b={id:nodes.length+1,...samples.at(-1),roads:[],pedestrian:true};
    const road={...way,a:a.id,b:b.id,kind:'pedestrian',hill:!way.encosta,hillInfill:true,infill:true,pedestrian:true,
      samples,length,sidewalk:0,lanes:1,markStart:0,markEnd:length};
    nodes.push(a,b);a.roads.push(road);b.roads.push(road);roads.push(road);network.pedestrianWays.push(road);
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1],b=samples[i],r=way.width/2,margin=r+58;
      const walk=section(a,b,-r,r,way.id);
      if(!walk)continue;
      put(sidewalk,walk);put(segments,{road,a,b,polygon:walk.polygon},walk.polygon);
      put(profileIndex,{road,a,b},[{x:Math.min(a.x,b.x)-margin,z:Math.min(a.z,b.z)-margin},{x:Math.max(a.x,b.x)+margin,z:Math.max(a.z,b.z)+margin}]);
    }
  }
  profileCache.clear();
  return network;
}

let cached=null;
export function getOfficialNetwork(){return cached??=createOfficialNetwork();}
export function isOfficialPaved(x,z,network=getOfficialNetwork()){
  return covered(network.asphalt,x,z)||covered(network.sidewalk,x,z);
}
export function addCurbCut(index,p,tangent,half,depth){
  const r=half+depth+2;
  put(index,{x:p.x,z:p.z,tx:tangent.tx,tz:tangent.tz,half,depth},
    [{x:p.x-r,z:p.z-r},{x:p.x+r,z:p.z+r}]);
}
export function cutsAt(network,key){
  return [...(network.crossings.get(key)??[]),...(network.garages.get(key)??[])];
}
// Keep the curb at the asphalt edge and let the sidewalk follow the
// street lengthwise. At junctions choose the closest pavement edge.
function walkVertex(x,z,network,base=profileVertex(network,x,z,'deck')){
  let best=Infinity,edge=base;
  for(const {a,b,road} of entriesAt(network.segments,x,z)){
    const dx=b.x-a.x,dz=b.z-a.z;
    const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
    const u=x-a.x-dx*t,v=z-a.z-dz*t,len=Math.hypot(u,v),d=len-road.width/2;
    if(d<=0)return base;
    if(d>=best||d>road.sidewalk+1.5)continue;
    best=d;edge=officialRoadBase(x-u*d/len,z-v*d/len,network);
  }
  return edge;
}
export function sidewalkBase(x,z,network=getOfficialNetwork()){
  return triangleHeight(x,z,(a,b)=>walkVertex(a,b,network));
}
export function officialDrivingHeight(x,z,network=getOfficialNetwork()){
  if(covered(network.asphalt,x,z))return officialRoadSurfaceHeight(x,z,network)+PAVEMENT_LIFT;
  if(covered(network.sidewalk,x,z)){
    const c=chunkAt(x,z);
    return sidewalkBase(x,z,network)+PAVEMENT_LIFT+curbHeight(x,z,cutsAt(network,chunkKey(c.x,c.z)));
  }
  return roadTerrainHeight(x,z,network);
}
export function isRoadMapPassable(x,z,network=getOfficialNetwork()){
  return Math.abs(x)<HALF_MAP&&Math.abs(z)<HALF_MAP&&(isOfficialLand(x,z)||isOfficialPaved(x,z,network));
}
export function canDriveRoadMap(state,vehicle=state.vehicle,network=getOfficialNetwork()){
  return canDriveOfficial(state,vehicle,(x,z)=>isRoadMapPassable(x,z,network));
}
export function stopAtRoadMapBoundary(state,previous,network=getOfficialNetwork()){
  return stopAtOfficialBoundary(state,previous,(x,z)=>isRoadMapPassable(x,z,network));
}
export function getRoadMapSpawn(id,network=getOfficialNetwork()){
  const target=OFFICIAL_SPAWNS.find(p=>p.id===id)??OFFICIAL_SPAWNS[0];
  let best=null,bestD=Infinity;
  for(const road of network.roads){
    if(road.infill||road.oneWay)continue;
    const start=Math.min(road.length*.35,Math.max(8,road.markStart+7));
    const end=Math.max(road.length*.65,Math.min(road.length-8,road.markEnd-7));
    for(const p of road.samples){
      if(p.s<start||p.s>end)continue;
      if(!isOfficialLand(p.x,p.z))continue;
      const q=across(p,road.width/2-(road.kind==='avenue'?LANE/2:road.width/(road.lanes*4)));
      const d=Math.hypot(q.x-target.x,q.z-target.z);
      if(d<bestD){bestD=d;best={x:q.x,z:q.z,yaw:Math.atan2(p.tx,-p.tz),speed:0};}
    }
  }
  return best??{...target,speed:0};
}

function chunkCells(entries,cx,cz){
  const x=cx*CHUNK_SIZE,z=cz*CHUNK_SIZE;
  return indexFootprints(entries,{x,z,right:x+CHUNK_SIZE-1,bottom:z+CHUNK_SIZE-1});
}
function subSegment(a,b,s){
  const t=clamp((s-a.s)/(b.s-a.s||1),0,1);
  return {...lerp(a,b,t),...norm(a.tx+(b.tx-a.tx)*t,a.tz+(b.tz-a.tz)*t),s};
}
function dashPieces(seg,left,right,period,on,tag,exactEdge=false){
  const {road,a,b}=seg,s0=Math.max(a.s,road.markStart),s1=Math.min(b.s,road.markEnd);
  if(s1<=s0)return [];
  const out=[];
  for(let s=Math.floor(s0/period)*period;s<s1;s+=period){
    const from=Math.max(s0,s),to=Math.min(s1,s+on);
    if(to<=from)continue;
    // Interrupt lane paint at the pedestrian crossings.
    const mid=(from+to)*.5,start=road.id==='road-1'?140-AXIS:END-700;
    const cross=road.kind==='diagonal'||road.kind==='arterial'||road.kind==='slip'?(road.crosswalkStations?.find(d=>Math.abs(mid-d)<6)??Infinity):road.kind==='avenue'?breaks.find(d=>Math.abs(mid-d)<6)??Infinity:
      start+140*Math.round((mid-start)/140);
    let spans=to<=cross-2||from>=cross+2?[[from,to]]:[[from,cross-2],[cross+2,to]];
    for(const [a,b] of road.junctionGaps??[])spans=spans.flatMap(([l,r])=>r<=a||l>=b?[[l,r]]:[[l,Math.min(r,a)],[Math.max(l,b),r]]);
    for(const [l,r] of spans)if(r>l){
      // Interpolate the same offset vertices used by the asphalt ribbon.
      const at=(station,d)=>lerp(across(a,d),across(b,d),(station-a.s)/(b.s-a.s||1));
      const polygon=exactEdge?[at(l,left),at(r,left),at(r,right),at(l,right)]:null;
      const e=exactEdge?(polygonArea(polygon)>1e-9?{roadId:tag,polygon}:null):section(subSegment(a,b,l),subSegment(a,b,r),left,right,tag);
      if(e)out.push(e);
    }
  }
  return out;
}
// Prepare only the data of one chunk. Road profiles and global indices stay
// in the main thread; the Worker receives compact segment metadata and a
// 33x33 elevation lattice, not a duplicate of the entire 8 km map.
export function prepareOfficialRoadChunk(cx,cz,network=getOfficialNetwork()){
  const key=chunkKey(cx,cz),all=network.asphalt.get(key)??[],sidewalk=network.sidewalk.get(key)??[];
  const source=network.segments.get(key)??[],paint=network.paint.get(key)??[],humpPaint=network.humpPaint.get(key)??[];
  const stops=network.stopIndex?.get(key)??[],humpSigns=network.humpSignIndex?.get(key)??[],speedSigns=network.speedSignIndex?.get(key)??[],signals=network.signalIndex.get(key)??[],lamps=network.lampIndex.get(key)??[],sourceBridges=network.bridgeIndex.get(key)??[];
  if(!all.length&&!sidewalk.length&&!source.length&&!paint.length&&!stops.length&&!humpSigns.length&&!speedSigns.length&&!signals.length&&!lamps.length&&!sourceBridges.length&&!network.hasWalks?.(key))return null;
  const compact=({road,a,b})=>({a,b,road:{id:road.id,kind:road.kind,width:road.width,sidewalk:road.sidewalk,lanes:road.lanes,oneWay:road.oneWay,markStart:road.markStart,markEnd:road.markEnd,crosswalkStations:road.crosswalkStations,junctionGaps:road.junctionGaps}});
  const heights=new Float64Array((CHUNK_SIZE+1)**2),bumps=new Float32Array(heights.length),walks=new Float64Array(heights.length);
  for(let z=0;z<=CHUNK_SIZE;z++)for(let x=0;x<=CHUNK_SIZE;x++){
    const i=z*(CHUNK_SIZE+1)+x,wx=cx*CHUNK_SIZE+x,wz=cz*CHUNK_SIZE+z;
    heights[i]=profileVertex(network,wx,wz,'deck');walks[i]=walkVertex(wx,wz,network,heights[i]);bumps[i]=humpVertex(wx,wz,network);
  }
  const cuts=cutsAt(network,key);
  const layer=network.walkLayer?.(cx,cz,sidewalk,walks,heights,cuts);
  return {cx,cz,walks,cuts,all,sidewalk,...layer,segs:source.map(compact),paint,humpPaint,signals,lamps,stops,humpSigns,speedSigns,bridges:sourceBridges.map(compact),heights,bumps};
}
export function buildOfficialRoadChunk(input){
  if(!input)return null;
  const {cx,cz,all,sidewalk,segs,paint,humpPaint,signals,lamps,stops,humpSigns,speedSigns,bridges,heights,bumps}=input;
  const heightAt=(x,z,raised=false)=>{
    const lx=clamp(x-cx*CHUNK_SIZE,0,CHUNK_SIZE),lz=clamp(z-cz*CHUNK_SIZE,0,CHUNK_SIZE);
    const ix=Math.min(CHUNK_SIZE-1,Math.floor(lx)),iz=Math.min(CHUNK_SIZE-1,Math.floor(lz)),u=lx-ix,v=lz-iz;
    const i=iz*(CHUNK_SIZE+1)+ix,y=j=>raised==='top'?input.top[j]:raised==='walk'?input.walks[j]:raised==='ground'?input.ground[j]:heights[j]+(raised?bumps[j]:0),a=y(i),b=y(i+1),c=y(i+CHUNK_SIZE+1),d=y(i+CHUNK_SIZE+2);
    return u+v<=1?a+u*(b-a)+v*(c-a):d+(1-u)*(c-d)+(1-v)*(b-d);
  };
  const white=[...paint],yellow=[...humpPaint];
  const surfaceAt=(x,z)=>heightAt(x,z,true);
  function edgePaint(seg,left,right){
    const entries=dashPieces(seg,left,right,1e6,1e6,seg.road.id,true);
    const masks=all.filter(e=>e.roadId!==seg.road.id);
    // The edge stripe stops anywhere another road or corner fan covers it.
    return entries.flatMap(e=>{
      let parts=[e.polygon];
      for(const mask of masks){parts=parts.flatMap(p=>subtractConvex(p,mask.polygon));if(!parts.length)break;}
      return parts.map(polygon=>({...e,polygon}));
    });
  }
  for(const seg of segs){
    if(seg.road.kind==='neighborhood')continue;
    const {road}=seg,half=road.width/2,solid=1e6;
    for(const side of [-1,1]){
      const edge=side*(half-.18);
      white.push(...edgePaint(seg,edge-.06,edge+.06));
      for(let i=1;i<road.lanes;i++){
        const line=side*(road.kind==='avenue'?ISLAND+LANE:i*half/road.lanes);
        white.push(...dashPieces(seg,line-.065,line+.065,7,3.1,road.id));
      }
    }
    if(road.oneWay)continue;
    if(road.kind==='avenue'){
      for(const side of [-1,1]){
        const edge=side*(ISLAND+.12);
        const island=gardens.find(([a,b])=>seg.b.s>a&&seg.a.s<b);
        if(island){
          const section={...seg,road:{...road,markStart:island[0],markEnd:island[1]}};
          yellow.push(...dashPieces(section,edge-.06,edge+.06,solid,solid,road.id));
        }
      }
    }else if(road.lanes===1)yellow.push(...dashPieces(seg,-.065,.065,7,3.1,road.id));
    else for(const side of [-1,1]){
      yellow.push(...dashPieces(seg,side*.14-.065,side*.14+.065,solid,solid,road.id));
    }
  }
  const walkIndex=chunkCells(sidewalk,cx,cz);
  const terraces=input.terraces??[],terraceIndex=chunkCells(terraces,cx,cz);
  const paved=(x,z)=>(isCovered(walkIndex,x,z)||isCovered(terraceIndex,x,z))&&!isCovered(asphaltIndex,x,z);
  const walkTop=input.top?(x,z)=>heightAt(x,z,'top'):
    (x,z)=>heightAt(x,z,'walk')+curbHeight(x,z,input.cuts)+PAVEMENT_LIFT;
  const bottom=input.ground?(x,z)=>heightAt(x,z,'ground'):heightAt;
  const asphaltIndex=chunkCells(all,cx,cz);
  function paintSurface(entries){
    // Clip the paint to the asphalt union in each terrain triangle.
    const tiles=surfaceTiles(chunkCells(entries,cx,cz));
    for(const tile of tiles){
      const masks=asphaltIndex.get(tile.x+','+tile.z)?.entries??[];
      const union=[];
      for(const p of tile.polygons)for(const mask of masks){
        const piece=intersectConvex(p,mask.polygon);
        if(!piece.length)continue;
        let parts=[piece];
        for(const prior of union)parts=parts.flatMap(q=>subtractConvex(q,prior));
        union.push(...parts);
      }
      tile.polygons=union;
    }
    return meshFromTiles(tiles,surfaceAt,PAVEMENT_LIFT+.014);
  }
  const origin=[cx*CHUNK_SIZE,cz*CHUNK_SIZE,CHUNK_SIZE];
  const exclusions=chunkCells([...all,...terraces],cx,cz);
  const walkMesh=curbWalls(meshFromTiles(surfaceTiles(walkIndex,exclusions),walkTop,0),
    (x,z)=>Math.min(walkTop(x,z),isCovered(asphaltIndex,x,z)?surfaceAt(x,z)+PAVEMENT_LIFT:bottom(x,z)),...origin,paved);
  // Separate levels must never be welded together at the X/Z boundary.
  // Riser faces join each flat landing to the sloped sidewalk or soil.
  const byLot=new Map();
  for(const t of terraces){
    const id=t.surfaceId??t.lotId;
    if(!byLot.has(id))byLot.set(id,[]);
    byLot.get(id).push(t);
  }
  for(const parts of byLot.values()){
    const {level,plane}=parts[0],idx=chunkCells(parts,cx,cz);
    const height=(x,z)=>level+(plane?((x-plane.x)*plane.dx+(z-plane.z)*plane.dz)*plane.grade:0);
    const mesh=curbWalls(meshFromTiles(surfaceTiles(idx,asphaltIndex),height,0),
      (x,z)=>Math.min(height(x,z),isCovered(walkIndex,x,z)?walkTop(x,z):bottom(x,z)),
      ...origin,(x,z)=>isCovered(idx,x,z));
    const offset=walkMesh.positions.length/3;
    walkMesh.positions.push(...mesh.positions);
    walkMesh.indices.push(...mesh.indices.map(i=>i+offset));
  }
  return {
    asphalt:meshFromTiles(surfaceTiles(asphaltIndex),surfaceAt,PAVEMENT_LIFT),
    sidewalk:walkMesh,
    white:paintSurface(white),
    yellow:paintSurface(yellow),
    signals,lamps,stops,humpSigns,speedSigns,bridges,
  };
}
export function officialRoadChunk(cx,cz,network=getOfficialNetwork()){
  return buildOfficialRoadChunk(prepareOfficialRoadChunk(cx,cz,network));
}



