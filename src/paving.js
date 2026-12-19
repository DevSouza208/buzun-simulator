import {fillFaces} from './walk-tools.js?v=0.0.42';
import {CURB} from './curbs.js?v=0.0.42';
import {rectangle} from './city-layout.js?v=0.0.42';

export function partsOf(path){
  if(path.mode==='fill')return fillFaces(path.points).map(polygon=>({a:polygon[0],b:polygon[0],polygon,width:0,fill:true,roadId:path.id}));
  if(path.type==='walk'){
    const dx=Math.sin(path.yaw)*path.depth/2,dz=Math.cos(path.yaw)*path.depth/2;
    return [{a:{x:path.x-dx,z:path.z-dz},b:{x:path.x+dx,z:path.z+dz},
      polygon:rectangle(path.x,path.z,path.yaw,path.width,path.depth),width:path.width,roadId:path.id}];
  }
  const parts=[],r=path.width/2;
  for(let i=0;i<path.points.length;i++){
    const a=path.points[i],b=path.points[i+1];
    const disk=Array.from({length:12},(_,j)=>{
      const angle=j*Math.PI/6;
      return {x:a.x+r*Math.cos(angle),z:a.z+r*Math.sin(angle)};
    });
    parts.push({a,b:a,polygon:disk,width:path.width,roadId:path.id});
    if(!b)continue;
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    if(len<.01)continue;
    // Keep the spatial index narrow even for long diagonal strokes.
    const n=Math.ceil(len/12);
    for(let k=0;k<n;k++){
      const t=(k+.5)/n;
      parts.push({a,b,width:path.width,roadId:path.id,
        polygon:rectangle(a.x+dx*t,a.z+dz*t,Math.atan2(dx,dz),path.width,len/n)});
    }
  }
  return parts;
}
export function projection(part,x,z){
  const {a,b}=part,dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
  const distance=Math.hypot(x-a.x-t*dx,z-a.z-t*dz);
  const u=Math.max(0,Math.min(1,(distance-part.width/2-1)/3.5));
  return {distance,weight:1-u*u*(3-2*u)};
}
// Follow longitudinal relief, limiting sideways tilt to 2%. Support the
// uphill edge, leaving a small retaining face on the downhill side.
export function alleyHeight(parts,x,z,terrain){
  let best=Infinity,closest;
  for(const part of parts){
    if(part.a===part.b)continue;
    const {distance}=projection(part,x,z);
    if(distance<best){best=distance;closest=part;}
  }
  if(!closest)return terrain(x,z)+CURB;
  const {a,b,width}=closest,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
  const nx=-dz/len,nz=dx/len,offset=(x-a.x)*nx+(z-a.z)*nz;
  const cx=x-nx*offset,cz=z-nz*offset,r=width*.5;
  const left=terrain(cx-nx*r,cz-nz*r),right=terrain(cx+nx*r,cz+nz*r);
  const slope=Math.max(-.02,Math.min(.02,(right-left)/width));
  return Math.max(left+slope*r,right-slope*r,terrain(cx,cz))+slope*offset+CURB;
}
