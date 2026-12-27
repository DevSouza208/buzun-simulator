import {places,reserves} from './coastal-plan.js?v=0.0.100';
export const MAP_SIZE=6000,HALF_MAP=3000,SEA_LEVEL=0,HEIGHT_SAMPLE_SPACING=1;
export const BIOMES=Object.freeze({sea:0,land:1,beach:2,rock:3,mountain:4});
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
const beach=x=>876+9*Math.sin(x/156)+.0003*Math.max(0,Math.abs(x)-1000)**2;
const west=z=>-953+9*Math.cos(z/139)-.00038*Math.max(0,-620-z)**2;
export function coastDistance(x,z){
  const marina=Math.hypot(x+440,Math.max(0,-545-z))-11;
  const canal=Math.hypot(z-310,Math.max(0,x-605))-10;
  return Math.min(beach(x)-z,x-west(z),marina,canal);
}
export function isOfficialSand(x,z){
  return beach(x)-z<42&&coastDistance(x,z)>0;
}
export function constrainCoast(x,z,h){
  const d=coastDistance(x,z);
  if(d<=0)return Math.max(-4,d*.5-.08);
  const reach=beach(x)-z<46?36:10;
  return Math.max(.02,Math.min(h,d/reach*3.5+Math.max(0,d-reach)*.3));
}
export function pitRadius(x,z){return Math.hypot(x-1360,(z+1010)*1.12)+5*Math.sin(x*.055)*Math.cos(z*.041)}
export function officialElevation(x,z){
  const rural=smooth((-z-620)/570),east=smooth((x-890)/440);
  const ridge=smooth((Math.max(-z,x)-2230)/680);
  let h=3.55+smooth((-z-420)/250)*3+
    rural*(18+8*Math.cos(x/140)*Math.sin(z/185))+east*12+ridge*(93+24*Math.sin(x/180+z/200));
  if(x>890&&z< -500&&z> -1520){
    const r=pitRadius(x,z);
    const terrace=6+9*smooth((r-120)/15)+10*smooth((r-188)/14)+10*smooth((r-254)/16);
    h+=(terrace-h)*smooth((440-r)/135);
  }
  // Broad inland hills, tapering to level sites along the waterfront.
  if(x>=-900&&x<=890&&z>=-620&&z<=820){
    const hill=(cx,cz,r)=>Math.exp(-((x-cx)**2+(z-cz)**2)/(r*r));
    const rise=11*hill(-681,-228,182)+14*hill(251,-318,212)+
      8*hill(-146,546,162)+12*hill(617,552,188)+6*hill(678,93,160);
    const edge=Math.min(x+900,890-x,z+620,820-z,Math.abs(x+440)-26,Math.abs(z-310)-26);
    let weight=smooth(edge/168);
    for(const [,l,t,r,b] of reserves)weight*=smooth(Math.hypot(Math.max(l-x,0,x-r),Math.max(t-z,0,z-b))/135);
    h+=rise*weight;
  }
  return constrainCoast(x,z,h);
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
  if(x>930&&z< -560&&pitRadius(x,z)<310)return BIOMES.rock;
  return Math.max(x,-z)>2770?BIOMES.mountain:BIOMES.land;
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
  if(biome===BIOMES.rock)return [0.34,.38,.42].map(v=>v+.035*Math.floor(y/8));
  if(biome!==BIOMES.land)return colors[biome];
  if(z< -840&&x<850){
    const row=Math.floor((z+.27*x)/92),col=Math.floor(x/155);
    const field=Math.abs(row*13+col*7)%4;
    return [[.55,.66,.31],[.74,.68,.34],[.41,.56,.29],[.62,.65,.34]][field];
  }
  return colors[1];
}
export const OFFICIAL_SPAWNS=Object.freeze(places);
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
