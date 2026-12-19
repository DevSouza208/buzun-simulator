// Deterministic landscaping on the same road, coastal and lot indices.
// Only the requested chunk creates any geometry or model instances.
import {CHUNK_SIZE} from './chunks.js?v=0.0.38';
import {localToWorld} from './city-access.js?v=0.0.38';
import {rectangle} from './city-layout.js?v=0.0.38';
import {intersectConvex,polygonArea} from './road-surface.js?v=0.0.38';
import {polyBounds,chunksForBounds,intersectsRoad} from './official-city-layout.js?v=0.0.38';
import {coastDistance,isOfficialLand} from './official-map.js?v=0.0.38';
import {urbanZoneAt,isBuildingZone,ZONES} from './official-urban.js?v=0.0.38';

// Avalanche each seed so neighboring cells and model/position rolls are independent.
function hash(x,z,s=0){
  let h=Math.imul(x,73856093)^Math.imul(z,19349663)^Math.imul(s+91,83492791);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
const zoneForPath=p=>isBuildingZone(urbanZoneAt(p.x,p.z))&&isOfficialLand(p.x,p.z)&&coastDistance(p.x,p.z)>2;
function clear(poly,index,network,own=null,margin=0){
  if(intersectsRoad(poly,network))return false;
  const seen=new Set();
  for(const key of chunksForBounds(polyBounds(poly)))for(const other of index.collisionChunks.get(key)??[]){
    if(other===own||seen.has(other))continue;seen.add(other);
    const shape=margin?rectangle(other.x,other.z,other.yaw,other.width+2*margin,other.depth+2*margin):other.polygon;
    if(intersectConvex(poly,shape).length)return false;
  }
  return true;
}
// Individual paved rear passage and side paths around houses. The strips
// follow the ground triangle mesh, leaving the raised entrance ramps intact.
export function rearWalkways(lot,index,network,heightAt,outlineOnly=false){
  if(lot.model.category!=='residential')return [];
  const w=1.05,g=.12,half=lot.width/2,depth=lot.depth/2;
  const strips=[
    [-half-g-w,-depth-g-w,half+g+w,-depth-g],
    [-half-g-w,-depth-g,-half-g,depth+g+w],
    [half+g,-depth-g,half+g+w,depth+g+w],
    [-half-g,depth+g,half+g,depth+g+w]
  ];
  const result=[];
  for(const [x0,z0,x1,z1] of strips){
    const poly=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>localToWorld(lot,x,z));
    if(!poly.every(zoneForPath)||!clear(poly,index,network,lot))continue;
    if(outlineOnly){result.push({polygons:[poly]});continue;}
    const longX=x1-x0>z1-z0,n=Math.ceil(Math.max(x1-x0,z1-z0)),sections=[],triangles=[];
    for(let i=0;i<=n;i++){
      const t=i/n,points=longX?[[x0+(x1-x0)*t,z0],[x0+(x1-x0)*t,z1]]:[[x0,z0+(z1-z0)*t],[x1,z0+(z1-z0)*t]];
      sections.push(points.map(([x,z])=>{const p=localToWorld(lot,x,z);return {...p,y:heightAt(p.x,p.z)+.035};}));
      if(i){const [a,b]=sections[i-1],[c,d]=sections[i];for(const tri of [[a,b,d],[a,d,c]])triangles.push(polygonArea(tri)>0?tri:[tri[0],tri[2],tri[1]]);}
    }
    result.push({sections,triangles,polygons:[poly],bounds:polyBounds(poly)});
  }
  return result;
}

export const LANDSCAPE_MODELS=Object.freeze({
  small:{id:'residential/tree-small',scale:7.6},large:{id:'residential/tree-large',scale:8.6},
  pine:{id:'landscape/pine',scale:2.8},crooked:{id:'landscape/pine-crooked',scale:2.6},
  bench:{id:'landscape/bench',scale:1.55}
});
export function landscapeChunk(cx,cz,index,network,heightAt){
  const result=[],baseX=cx*CHUNK_SIZE,baseZ=cz*CHUNK_SIZE;
  // Five-metre cells with a jittered centre and at least 3 m between trunks.
  const steps=6,cell=CHUNK_SIZE/steps;
  for(let j=0;j<steps;j++)for(let i=0;i<steps;i++){
    const gx=cx*steps+i,gz=cz*steps+j,r=hash(gx,gz);
    const x=baseX+(i+.5)*cell+(hash(gx,gz,1)-.5)*2.3;
    const z=baseZ+(j+.5)*cell+(hash(gx,gz,2)-.5)*2.3;
    const zone=urbanZoneAt(x,z),park=[ZONES.park,ZONES.grass,ZONES.cemetery].includes(zone);
    if(!park&&!isBuildingZone(zone))continue;
    const density=park?.74:zone===ZONES.industrial?.23:zone===ZONES.urban?.48:.57;
    if(r>density||!isOfficialLand(x,z)||coastDistance(x,z)<3)continue;
    const roll=hash(gx,gz,3);
    const model=roll<(park?.42:.11)?LANDSCAPE_MODELS.pine:
      roll<(park?.57:.16)?LANDSCAPE_MODELS.crooked:
      roll<.75?LANDSCAPE_MODELS.large:LANDSCAPE_MODELS.small;
    const scale=model.scale*(.86+hash(gx,gz,5)*.28),yaw=hash(gx,gz,6)*Math.PI*2;
    const radius=park?1.45:1.0,poly=rectangle(x,z,0,radius*2,radius*2);
    // Explicit clearance from the buildings, side paths, roadway and water.
    if(!clear(poly,index,network,null,1.4))continue;
    // Keep entrances and garage ramps usable even on deep setbacks.
    const nearby=index.accessChunks.get(cx+','+cz)??[];
    if(nearby.some(lot=>{
      const dx=x-lot.x,dz=z-lot.z,c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
      const u=dx*c-dz*s,v=dx*s+dz*c;
      return Math.abs(v)<lot.depth/2+8&&lot.model.entrances.some(d=>
        (d.rear?v<0:v>0)&&Math.abs(u-d.x)<d.width/2+.6);
    }))continue;
    const y=heightAt(x,z);
    if(!poly.every(p=>isOfficialLand(p.x,p.z)&&Math.abs(heightAt(p.x,p.z)-y)<1.2))continue;
    result.push({model,x,z,y,yaw,scale});
    if(park&&hash(gx,gz,7)<.08){
      const bx=x+2.8,bz=z,foot=rectangle(bx,bz,0,1.5,.9);
      if(bx<baseX+CHUNK_SIZE&&clear(foot,index,network,null,1.5)&&foot.every(p=>isOfficialLand(p.x,p.z)&&coastDistance(p.x,p.z)>2))
        result.push({model:LANDSCAPE_MODELS.bench,x:bx,z:bz,y:heightAt(bx,bz),yaw,scale:LANDSCAPE_MODELS.bench.scale});
    }
  }
  return result;
}
