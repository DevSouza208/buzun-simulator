// Shared metric alignment for the actual waterway, both maps and the roads.
// Z decreases inland; the channel bends gently east toward the north.
export const CANAL_HALF_WIDTH=13,CANAL_BANK_OFFSET=40;
const clamp=t=>Math.max(0,Math.min(1,t));
export function canalX(z){
  const t=clamp((-z-250)/700);
  return -760+290*t*t*(3-2*t);
}
export function canalDistance(x,z){
  const t=clamp((-z-250)/700),slope=290*6*t*(1-t)/700;
  return Math.abs(x-canalX(z))/Math.sqrt(1+slope*slope)-CANAL_HALF_WIDTH;
}
export const bankPoint=z=>({x:canalX(z)-CANAL_BANK_OFFSET,z});
export function bankPath(from,to){
  const n=Math.ceil(Math.abs(to-from)/50);
  return Array.from({length:n+1},(_,i)=>bankPoint(from+(to-from)*i/n));
}
export const IPES_WEST=[{x:70,z:-600},{x:-90,z:-585},{x:-320,z:-491},{x:-560,z:-440},bankPoint(-440)];
export const IPES_EAST=[{x:70,z:-600},{x:235,z:-610},{x:420,z:-670},{x:590,z:-780},{x:750,z:-905}];
export const LUZ_EXTENSION=[{x:-271.367,z:-930.355},{x:-330,z:-951},{x:-405,z:-951},bankPoint(-930)];
const routes=[IPES_WEST,IPES_EAST,LUZ_EXTENSION];
function segmentDistance(x,z,a,b){
  const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz));
  return Math.hypot(x-a.x-dx*t,z-a.z-dz*t);
}
export function newAvenueDistance(x,z){
  // Beyond 165 m the terrain shoulder is already saturated.
  let d=Math.min(165,Math.abs(x-canalX(z)+CANAL_BANK_OFFSET));
  for(const route of routes)for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i];
    if(x<Math.min(a.x,b.x)-d||x>Math.max(a.x,b.x)+d||z<Math.min(a.z,b.z)-d||z>Math.max(a.z,b.z)+d)continue;
    d=Math.min(d,segmentDistance(x,z,a,b));
  }
  return d;
}
