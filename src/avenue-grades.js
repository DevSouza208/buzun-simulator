import {AXIS,LENGTH} from './boulevard.js?v=0.0.184';
import {SE,tx,tz} from './diagonal.js?v=0.0.184';

// Heights relative to the beachfront. Each transition has zero slope at
// both ends, leaving level approaches to the three intersections.
export const PLAZA_RISE=6.5;
function ease(t){
  t=Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}
export function floresRise(s){
  return -1.3*ease((s-45)/130)+(PLAZA_RISE+1.3)*ease((s-175)/330);
}
export function luzRise(s){
  // Local station runs from the plaza toward the coast.
  return PLAZA_RISE+4*ease((s-115)/265)-(PLAZA_RISE+4)*ease((s-380)/(SE-470));
}
export function districtRise(x,z){
  if(z>=-32)return 0;
  const dx=x-AXIS,dz=z+LENGTH;
  const s=dx*tx+dz*tz;
  const toLuz=Math.abs(dx*tz-dz*tx);
  const toFlores=Math.abs(dx);
  // Blend only between the corridors. Keep the road, sidewalk and frontage
  // on a common longitudinal profile across the entire street width.
  const blend=ease((toFlores-toLuz+36)/72);
  const shoreline=ease((-z-32)/Math.max(15,toLuz-24));
  return floresRise(-z)*(1-blend)+luzRise(s)*blend*shoreline;
}



