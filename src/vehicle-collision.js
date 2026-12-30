import {vehicleHandling} from './vehicle-handling.js?v=0.0.184';
// Small planar rigid-body solver. Only invoked for nearby car contacts;
// ordinary NPC navigation stays kinematic.
import {rectangle} from './city-layout.js?v=0.0.184';
import {intersectConvex} from './road-surface.js?v=0.0.184';
const dot=(a,b)=>a.x*b.x+a.z*b.z;
const cross=(a,b)=>a.x*b.z-a.z*b.x;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const axis=yaw=>[{x:Math.cos(yaw),z:Math.sin(yaw)},{x:Math.sin(yaw),z:-Math.cos(yaw)}];

export function collisionBody(state,vx,vz,omega=0){
  const width=state.vehicle?.width??1.78,length=state.vehicle?.length??3.8;
  const offset=state.vehicle?.centerForward??0;
  // Catalog vehicles have calibrated gameplay masses; NPCs and anonymous
  // fixtures retain the original footprint-based fallback.
  const mass=state.vehicle?.mass??vehicleHandling(state.vehicle).mass??clamp(width*length*190,900,6500);
  return {x:state.x+Math.sin(state.yaw)*offset,z:state.z-Math.cos(state.yaw)*offset,yaw:state.yaw,
    vx,vz,omega,width,length,offset,mass,invMass:1/mass,invInertia:12/(mass*(width**2+length**2))};
}
export function bodyPosition(body){
  return {x:body.x-Math.sin(body.yaw)*body.offset,z:body.z+Math.cos(body.yaw)*body.offset,yaw:body.yaw};
}
export function contactBetween(a,b){
  const delta={x:b.x-a.x,z:b.z-a.z};
  if(Math.hypot(delta.x,delta.z)>(Math.hypot(a.width,a.length)+Math.hypot(b.width,b.length))/2)return null;
  const aa=axis(a.yaw),ba=axis(b.yaw);
  let depth=Infinity,normal=null;
  for(const n of [...aa,...ba]){
    const reach=(o,axes)=>Math.abs(dot(n,axes[0]))*o.width/2+Math.abs(dot(n,axes[1]))*o.length/2;
    const d=dot(delta,n),overlap=reach(a,aa)+reach(b,ba)-Math.abs(d);
    if(overlap<=0)return null;
    if(overlap<depth){depth=overlap;normal=d<0?{x:-n.x,z:-n.z}:n;}
  }
  const poly=intersectConvex(rectangle(a.x,a.z,-a.yaw,a.width,a.length),rectangle(b.x,b.z,-b.yaw,b.width,b.length));
  if(!poly.length)return null;
  const point=poly.reduce((p,q)=>({x:p.x+q.x/poly.length,z:p.z+q.z/poly.length}),{x:0,z:0});
  return {normal,depth,point};
}
export function resolveVehicleContact(a,b){
  const c=contactBetween(a,b);if(!c)return null;
  const n=c.normal,rA={x:c.point.x-a.x,z:c.point.z-a.z},rB={x:c.point.x-b.x,z:c.point.z-b.z};
  const relative=()=>({x:b.vx-b.omega*rB.z-a.vx+a.omega*rA.z,z:b.vz+b.omega*rB.x-a.vz-a.omega*rA.x});
  const denominator=d=>a.invMass+b.invMass+cross(rA,d)**2*a.invInertia+cross(rB,d)**2*b.invInertia;
  function impulse(d,j){
    a.vx-=d.x*j*a.invMass;a.vz-=d.z*j*a.invMass;a.omega-=cross(rA,d)*j*a.invInertia;
    b.vx+=d.x*j*b.invMass;b.vz+=d.z*j*b.invMass;b.omega+=cross(rB,d)*j*b.invInertia;
  }
  const closing=Math.max(0,-dot(relative(),n));
  if(closing>0){
    const j=closing*(closing>2?1.13:1)/denominator(n);
    impulse(n,j);
    const tangent={x:-n.z,z:n.x};
    impulse(tangent,clamp(-dot(relative(),tangent)/denominator(tangent),-.28*j,.28*j));
  }
  // Split the penetration by mass, even for a contact already separating.
  const sep=c.depth+.012,total=a.invMass+b.invMass;
  a.x-=n.x*sep*a.invMass/total;a.z-=n.z*sep*a.invMass/total;
  b.x+=n.x*sep*b.invMass/total;b.z+=n.z*sep*b.invMass/total;
  return {...c,closing};
}

