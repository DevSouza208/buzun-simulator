import {polygonArea,pointInConvex} from './road-surface.js?v=0.0.180';
import {chunkAt,chunkKey} from './chunks.js?v=0.0.180';

const turn=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
const between=(a,b,p)=>p.x>=Math.min(a.x,b.x)&&p.x<=Math.max(a.x,b.x)&&p.z>=Math.min(a.z,b.z)&&p.z<=Math.max(a.z,b.z);
function crosses(a,b,c,d){
  const u=turn(a,b,c),v=turn(a,b,d),s=turn(c,d,a),t=turn(c,d,b);
  return u*v<0&&s*t<0||!u&&between(a,b,c)||!v&&between(a,b,d)||!s&&between(c,d,a)||!t&&between(c,d,b);
}
// Simple concave outlines become convex faces for the existing cell clipper.
export function fillFaces(points){
  const ring=points.slice(),out=[];
  if(ring.length<3||ring.length>128)return [];
  if(polygonArea(ring)<0)ring.reverse();
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length];
    for(let j=i+2;j<ring.length;j++){
      if(i===0&&j===ring.length-1)continue;
      if(crosses(a,b,ring[j],ring[(j+1)%ring.length]))return [];
    }
  }
  while(ring.length>=3){
    const i=ring.findIndex((b,i)=>{
      const a=ring.at(i-1),c=ring[(i+1)%ring.length];
      if(turn(a,b,c)<=1e-7)return false;
      const tri=[a,b,c];
      if(ring.some(p=>!tri.includes(p)&&pointInConvex(tri,p.x,p.z)))return false;
      out.push(tri);return true;
    });
    if(i<0)return [];
    ring.splice(i,1);
  }
  return out;
}
export function snapEdge(p,network,index,skip){
  let best=.65,result=p;
  const c=chunkAt(p.x,p.z);
  for(let x=c.x-1;x<=c.x+1;x++)for(let z=c.z-1;z<=c.z+1;z++){
    const key=chunkKey(x,z);
    for(const list of [network.sidewalk.get(key),index.paving.get(key)]){
      for(const {polygon,roadId} of list??[]){
        if(roadId===skip)continue;
        for(let i=0;i<polygon.length;i++){
          const a=polygon[i],b=polygon[(i+1)%polygon.length],dx=b.x-a.x,dz=b.z-a.z;
          const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
          const u=a.x+dx*t,v=a.z+dz*t,d=Math.hypot(p.x-u,p.z-v);
          if(d>=best)continue;
          if(list===network.sidewalk.get(key)&&network.asphalt.get(key)?.some(e=>pointInConvex(e.polygon,u,v)))continue;
          best=d;result={x:u,z:v,y:p.y};
        }
      }
    }
  }
  return result;
}



