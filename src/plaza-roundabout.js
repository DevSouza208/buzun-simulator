// Praça da Luz: metric geometry shared by roads, map and traffic.
import {AXIS,LENGTH} from './boulevard.js?v=0.0.175';
export const LUZ_ROUNDABOUT=Object.freeze({x:AXIS,z:-LENGTH,inner:24,outer:36,lanes:3,laneWidth:4,approach:64,trim:30});
const TAU=Math.PI*2;
export const plazaRadius=(x,z)=>Math.hypot(x-LUZ_ROUNDABOUT.x,z-LUZ_ROUNDABOUT.z);
export function plazaPoint(angle,r){
  return {x:LUZ_ROUNDABOUT.x+Math.cos(angle)*r,z:LUZ_ROUNDABOUT.z+Math.sin(angle)*r};
}
export function ringParts(inner,outer,start=0,end=TAU,step=.035){
  const n=Math.ceil((end-start)/step),out=[];
  for(let i=0;i<n;i++){
    const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n;
    out.push([plazaPoint(a,inner),plazaPoint(a,outer),plazaPoint(b,outer),plazaPoint(b,inner)]);
  }
  return out;
}
export function plazaArmAngle(p){return Math.atan2(p.z-LUZ_ROUNDABOUT.z,p.x-LUZ_ROUNDABOUT.x);}
const point=(theta,r)=>({...plazaPoint(theta,r),tx:Math.sin(theta),tz:-Math.cos(theta)});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function cubic(a,b,h1,h2){
  const c={x:a.x+a.tx*h1,z:a.z+a.tz*h1},d={x:b.x-b.tx*h2,z:b.z-b.tz*h2};
  const n=Math.ceil((Math.hypot(b.x-a.x,b.z-a.z)+h1+h2)/.8);
  return Array.from({length:n+1},(_,i)=>{
    const t=i/n,u=1-t;
    const x=u**3*a.x+3*u*u*t*c.x+3*u*t*t*d.x+t**3*b.x,z=u**3*a.z+3*u*u*t*c.z+3*u*t*t*d.z+t**3*b.z;
    const dx=3*u*u*(c.x-a.x)+6*u*t*(d.x-c.x)+3*t*t*(b.x-d.x),dz=3*u*u*(c.z-a.z)+6*u*t*(d.z-c.z)+3*t*t*(b.z-d.z),len=Math.hypot(dx,dz)||1;
    return {x,z,tx:dx/len,tz:dz/len};
  });
}
// Counter-clockwise in map coordinates. Enter and leave tangentially;
// every trajectory stays on one of the three concentric driving lanes.
export function plazaTrajectory(from,to,inAngle,outAngle,index,covered){
  const r=LUZ_ROUNDABOUT.inner+(index+.5)*LUZ_ROUNDABOUT.laneWidth;
  const sweep=((inAngle-outAngle)%TAU+TAU)%TAU||TAU;
  for(const angle of [.42,.32,.23,.15]){
    const bend=Math.min(angle,sweep*.42);
    const enter=inAngle-bend,exit=inAngle-sweep+bend;
    const a=point(enter,r),b=point(exit,r);
    for(const h of [17,13,21,9]){
      const first=cubic(from,a,h,Math.min(h,12)),last=cubic(b,to,Math.min(h,12),h);
      const n=Math.max(2,Math.ceil((enter-exit)*r/.85));
      const middle=Array.from({length:n-1},(_,i)=>point(enter+(exit-enter)*(i+1)/n,r));
      const points=[...first,...middle,...last];
      if(!points.every(p=>[-.95,0,.95].every(k=>covered(p.x-p.tz*k,p.z+p.tx*k))))continue;
      let s=0;
      points.forEach((p,i)=>{if(i)s+=Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z);p.s=s;p.curvature=0;});
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],k=Math.acos(clamp(a.tx*b.tx+a.tz*b.tz,-1,1))/Math.max(.1,b.s-a.s);
        a.curvature=Math.max(a.curvature,k);b.curvature=k;
      }
      return points;
    }
  }
  return null;
}

