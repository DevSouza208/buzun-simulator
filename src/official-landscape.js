// Deterministic landscaping on the same road, coastal and lot indices.
// Only the requested chunk creates any geometry or model instances.
import {CHUNK_SIZE} from './chunks.js?v=0.0.27';
import {localToWorld} from './city-access.js?v=0.0.27';
import {rectangle} from './city-layout.js?v=0.0.27';
import {intersectConvex,polygonArea} from './road-surface.js?v=0.0.27';
import {polyBounds,chunksForBounds,intersectsRoad} from './official-city-layout.js?v=0.0.27';
import {coastDistance,isOfficialLand} from './official-map.js?v=0.0.27';
import {urbanZoneAt,isBuildingZone,ZONES} from './official-urban.js?v=0.0.27';

const hash=(x,z,s=0)=>((Math.imul(x+177,73856093)^Math.imul(z+273,19349663)^Math.imul(s+91,83492791))>>>0)/4294967296;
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
export function rearWalkways(lot,index,network,heightAt){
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
  small:{id:'residential/tree-small',scale:4.4},large:{id:'residential/tree-large',scale:5.2},
  pine:{id:'landscape/pine',scale:1.55},crooked:{id:'landscape/pine-crooked',scale:1.55},
  bench:{id:'landscape/bench',scale:1.55}
});
export function landscapeChunk(cx,cz,index,network,heightAt){
  const result=[],baseX=cx*CHUNK_SIZE,baseZ=cz*CHUNK_SIZE;
  // World-aligned cells with jitter, so unloading/reloading always gives
  // exactly the same trees. Four-by-four candidates, not a world-wide loop.
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const gx=cx*4+i,gz=cz*4+j,r=hash(gx,gz),x=baseX+i*8+1.7+hash(gx,gz,1)*4.6,z=baseZ+j*8+1.7+hash(gx,gz,2)*4.6;
    const zone=urbanZoneAt(x,z),park=[ZONES.park,ZONES.grass,ZONES.cemetery].includes(zone);
    if(!park&&!isBuildingZone(zone))continue;
    const density=park?.52:zone===ZONES.industrial?.12:zone===ZONES.urban?.30:.37;
    if(r>density||!isOfficialLand(x,z)||coastDistance(x,z)<3)continue;
    const model=park?(hash(gx,gz,3)<.43?LANDSCAPE_MODELS.pine:hash(gx,gz,4)<.12?LANDSCAPE_MODELS.crooked:LANDSCAPE_MODELS.large):hash(gx,gz,3)<.55?LANDSCAPE_MODELS.small:LANDSCAPE_MODELS.large;
    const scale=model.scale*(.86+hash(gx,gz,5)*.28),yaw=hash(gx,gz,6)*Math.PI*2;
    const radius=park?1.45:1.0,poly=rectangle(x,z,0,radius*2,radius*2);
    // Explicit clearance from the buildings, side paths, roadway and water.
    const y=heightAt(x,z);
    if(!clear(poly,index,network,null,2.2)||!poly.every(p=>isOfficialLand(p.x,p.z)&&Math.abs(heightAt(p.x,p.z)-y)<1.2))continue;
    result.push({model,x,z,y,yaw,scale});
    if(park&&hash(gx,gz,7)<.08){
      const bx=x+2.8,bz=z,foot=rectangle(bx,bz,0,1.5,.9);
      if(bx<baseX+CHUNK_SIZE&&clear(foot,index,network,null,1.5)&&foot.every(p=>isOfficialLand(p.x,p.z)&&coastDistance(p.x,p.z)>2))
        result.push({model:LANDSCAPE_MODELS.bench,x:bx,z:bz,y:heightAt(bx,bz),yaw,scale:LANDSCAPE_MODELS.bench.scale});
    }
  }
  return result;
}
