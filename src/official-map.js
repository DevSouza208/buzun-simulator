import {suburbElevation,hillContains,encostaContains} from './suburb.js?v=0.0.187';
import {canalDistance,canalX,newAvenueDistance} from './canal-avenues.js?v=0.0.187';
import {districtRise} from './avenue-grades.js?v=0.0.187';
import {diagonalDistance} from './diagonal.js?v=0.0.187';
import {AXIS,LENGTH} from './boulevard.js?v=0.0.187';
import {PHASE2_ACCESS_SPAWNS} from './phase2-districts.js?v=0.0.187';
import {places,LEVEL} from './orla.js?v=0.0.187';
export const MAP_SIZE=2000,HALF_MAP=1000,SEA_LEVEL=0,HEIGHT_SAMPLE_SPACING=1;
export const BIOMES=Object.freeze({sea:0,land:1,beach:2,rock:3,mountain:4});
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
export function coastDistance(x,z){
  return Math.min(52+3*Math.sin(x/75)+1.8*Math.cos(x/33)-z,902-Math.abs(x),canalDistance(x,z));
}
export function isOfficialSand(x,z){return coastDistance(x,z)>0&&(z>15.7||Math.abs(x)>835)}
export function constrainCoast(x,z,h){
  const d=coastDistance(x,z);
  if(d<=0)return Math.max(-6,d*.35-.04);
  // The built-up east bank beside the Orla is a quay, not a natural beach
  // slope. Keep the canal itself open and taper the raised bank into the
  // natural terrain before the next bridge. Existing pads sit on solid soil.
  const quay=x>canalX(z)&&canalDistance(x,z)<29&&z>-100&&z<0?smooth((z+100)/16)*smooth(-z/10):0;
  const naturalCap=LEVEL*d/29;
  const quayCap=LEVEL*smooth(d/2.5);
  const cap=naturalCap+Math.max(0,quayCap-naturalCap)*quay;
  return Math.min(h,cap);
}
const corridor=(x,z)=>Math.min(Math.max(Math.abs(x-AXIS)-45,-z-LENGTH-25),diagonalDistance(x,z)-57,newAvenueDistance(x,z)-50);
export function officialElevation(x,z){
  const rise=smooth((-z-48)/180)*smooth(corridor(x,z)/110);
  return constrainCoast(x,z,suburbElevation(x,z,LEVEL+districtRise(x,z)+rise*(25+8*Math.sin(x/84)+6*Math.cos(z/42+x/71))));
}
export function officialTerrainHeight(x,z) {
  const ix=Math.floor(x),iz=Math.floor(z),u=x-ix,v=z-iz;
  const a=officialElevation(ix,iz),b=officialElevation(ix+1,iz),c=officialElevation(ix,iz+1);
  if (u+v<=1)return a+u*(b-a)+v*(c-a);
  const d=officialElevation(ix+1,iz+1);
  return d+(1-u)*(c-d)+(1-v)*(b-d);
}
export function officialBiome(x,z) {
  if(coastDistance(x,z)<=0)return BIOMES.sea;
  if(isOfficialSand(x,z))return BIOMES.beach;
  return z< -210 && !hillContains(x,z) && !encostaContains(x,z) && corridor(x,z)>45?BIOMES.mountain:BIOMES.land;
}
export function isOfficialLand(x,z) {
  return Math.abs(x)<HALF_MAP && Math.abs(z)<HALF_MAP &&
    officialTerrainHeight(x,z)>.65 && officialBiome(x,z)!==BIOMES.mountain;
}
export function canDriveOfficial(state,vehicle=state.vehicle,landAt=isOfficialLand) {
  const w=(vehicle?.width??1.82)/2,l=(vehicle?.length??3.66)/2;
  const fx=Math.sin(state.yaw),fz=-Math.cos(state.yaw),rx=Math.cos(state.yaw),rz=Math.sin(state.yaw);
  if(!landAt(state.x,state.z))return false;
  for(const a of [-l,l]) for(const b of [-w,w]){
    const front=a+(vehicle?.centerForward??0);
    if(!landAt(state.x+fx*front+rx*b,state.z+fz*front+rz*b))return false;
  }
  return true;
}
export function stopAtOfficialBoundary(state,previous,landAt=isOfficialLand) {
  if(canDriveOfficial(state,state.vehicle,landAt))return false;
  Object.assign(state,{x:previous.x,z:previous.z,yaw:previous.yaw,distance:previous.distance,
    speed:0,yawRate:0,driveAcceleration:0,longitudinalAcceleration:0});
  return true;
}

const colors=[
  [0.27,0.53,0.67], // submerged; the water plane is separate
  [0.51,0.65,0.46],
  [0.84,0.76,0.56],
  [0.47,0.48,0.43],
  [0.49,0.46,0.42],
];
export function officialColorAt(x,z,y=officialElevation(x,z)){
  const biome=officialBiome(x,z);
  return colors[biome];
}
export const OFFICIAL_SPAWNS=Object.freeze([...places,...PHASE2_ACCESS_SPAWNS]);
export function getOfficialSpawn(id) {
  const point=OFFICIAL_SPAWNS.find(p=>p.id===id)??OFFICIAL_SPAWNS[0];
  return {x:point.x,z:point.z,yaw:point.yaw,speed:0};
}
export function readMapSelection(search='') {
  const params=new URLSearchParams(search);
  const id=params.get('map')==='official'?'official':'test';
  const spawn=OFFICIAL_SPAWNS.some(p=>p.id===params.get('spawn'))?params.get('spawn'):OFFICIAL_SPAWNS[0].id;
  return {id,spawn};
}



