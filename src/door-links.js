import {localToWorld} from './city-access.js?v=0.0.188';
import {pointInConvex,polygonArea} from './road-surface.js?v=0.0.188';
import {chunkAt,chunkKey} from './chunks.js?v=0.0.188';
import {officialDrivingHeight,isOfficialPaved} from './official-roads.js?v=0.0.188';
import {coastDistance} from './official-map.js?v=0.0.188';
import {alleyHeight} from './paving.js?v=0.0.188';

function alleyAt(index,x,z){
  const c=chunkAt(x,z);
  return index.paving?.get(chunkKey(c.x,c.z))?.filter(p=>pointInConvex(p.polygon,x,z))??[];
}
// Trace outward from each doorway. A rear entrance may face an alley
// even if its building was originally placed on a different street.
export function doorLink(lot,door,index,network,terrain){
  const sign=door.rear?-1:1,half=door.width/2+.08;
  const front=lot.depth/2+.08;
  const at=(d,offset=0)=>localToWorld(lot,door.x+offset,sign*(front+d));
  // Dock the entire opening, not just its centre. On a diagonal the
  // opposite corners can reach the footway at different distances.
  function surface(p){
    const c=chunkAt(p.x,p.z),key=chunkKey(c.x,c.z);
    if(isOfficialPaved(p.x,p.z,network)){
      if(network.asphalt.get(key)?.some(e=>pointInConvex(e.polygon,p.x,p.z)))return 'road';
      if(!index.erasers?.get(key)?.some(e=>pointInConvex(e.polygon,p.x,p.z)))return 'street';
    }
    return door.kind!=='garage'&&alleyAt(index,p.x,p.z).length?'alley':null;
  }
  let end=null;
  const maxApproach=Math.max(12,Math.min(30,door.approachLength??12));
  for(let i=0;i<=Math.floor(maxApproach/.2);i++){
    const d=i*.2,p=at(d);
    if(coastDistance(p.x,p.z)<1)break;
    const kind=surface(p);
    if(kind==='road')break;
    if(!kind)continue;
    const span=Math.ceil(2*half/.2);
    let clear=true;
    for(let j=0;j<=span;j++){
      const offset=half*(2*j/span-1);
      if(surface(at(d+.08,offset))!==kind){clear=false;break;}
    }
    if(clear){end={d:d+.08,kind};break;}
  }
  if(!end)return null;
  const dst=at(end.d),start=lot.base+door.sill+.012;
  const finish=end.kind==='street'?officialDrivingHeight(dst.x,dst.z,network):
    alleyHeight(alleyAt(index,dst.x,dst.z),dst.x,dst.z,terrain);
  const run=front-door.z*sign+end.d;
  if(run<.05)return null;
  const steps=Math.max(2,Math.ceil(run/.45)),sections=[],triangles=[];
  let slope=0;
  for(let i=0;i<=steps;i++){
    const t=i/steps,d=end.d-run*(1-t),edges=[at(d,-half),at(d,half)];
    const y=i===0?start:i===steps?finish:lot.model.urbanFrontage?start+(finish-start)*t:Math.max(start+(finish-start)*t,...edges.map(p=>terrain(p.x,p.z)+.028),terrain(at(d).x,at(d).z)+.028);
    const pair=edges.map(p=>({...p,y}));
    if(i){
      const [a,b]=sections[i-1],[c,e]=pair;
      slope=Math.max(slope,Math.abs(y-a.y)*steps/run);
      for(const tri of [[a,b,e],[a,e,c]])triangles.push(polygonArea(tri)>0?tri:[tri[0],tri[2],tri[1]]);
    }
    sections.push(pair);
  }
  const points=sections.flat();
  return {door,sections,triangles,polygons:triangles,run,slope,destination:end.kind,
    bounds:{minX:Math.min(...points.map(p=>p.x)),maxX:Math.max(...points.map(p=>p.x)),minZ:Math.min(...points.map(p=>p.z)),maxZ:Math.max(...points.map(p=>p.z))}};
}



