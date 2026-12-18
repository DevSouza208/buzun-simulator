import { GRID_SIZE, HEIGHT_RLE, BIOME_RLE } from './official-terrain-data.js?v=0.0.21';

// Logical world: 8,000 x 8,000 m, centered on the origin. The artwork is
// fitted at its native aspect ratio; the north/south margins are extended.
export const MAP_SIZE = 8000;
export const HALF_MAP = MAP_SIZE / 2;
export const SEA_LEVEL = 0;
export const HEIGHT_SAMPLE_SPACING = MAP_SIZE / (GRID_SIZE - 1);
export const BIOMES = Object.freeze({ sea:0, land:1, beach:2, rock:3, mountain:4 });

function decode(rle) {
  const input = atob(rle);
  const result = new Uint8Array(GRID_SIZE * GRID_SIZE);
  let offset = 0;
  for (let i=0; i<input.length; i+=2) {
    const count = input.charCodeAt(i), value=input.charCodeAt(i+1);
    if (!count || offset+count>result.length) throw new Error('Dados do terreno inválidos.');
    result.fill(value,offset,offset+count);
    offset+=count;
  }
  if (offset!==result.length) throw new Error('Dados do terreno incompletos.');
  return result;
}
const heights=decode(HEIGHT_RLE),biomes=decode(BIOME_RLE);
const gridCoordinate = value=>Math.max(0,Math.min(GRID_SIZE-1,(value+HALF_MAP)/HEIGHT_SAMPLE_SPACING));
function coordinates(x,z) {
  const gx=gridCoordinate(x),gz=gridCoordinate(z);
  const ix=Math.min(GRID_SIZE-2,Math.floor(gx)),iz=Math.min(GRID_SIZE-2,Math.floor(gz));
  return [iz*GRID_SIZE+ix,gx-ix,gz-iz];
}
function interpolate(data,x,z) {
  const [i,u,v]=coordinates(x,z);
  const a=data[i],b=data[i+1],c=data[i+GRID_SIZE],d=data[i+GRID_SIZE+1];
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
}
// Control lattice -> continuous elevation -> exact 1 m mesh triangles.
export function officialElevation(x,z) { return interpolate(heights,x,z)-20; }
export function officialTerrainHeight(x,z) {
  const ix=Math.floor(x),iz=Math.floor(z),u=x-ix,v=z-iz;
  const a=officialElevation(ix,iz),b=officialElevation(ix+1,iz),c=officialElevation(ix,iz+1);
  if (u+v<=1)return a+u*(b-a)+v*(c-a);
  const d=officialElevation(ix+1,iz+1);
  return d+(1-u)*(c-d)+(1-v)*(b-d);
}
export function officialBiome(x,z) {
  return biomes[Math.round(gridCoordinate(z))*GRID_SIZE+Math.round(gridCoordinate(x))];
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
// Blend the four biome samples so the source raster never draws a square
// seam or hard color edge on the 1 m terrain mesh.
export function officialColorAt(x,z,y=officialElevation(x,z)) {
  const [i,u,v]=coordinates(x,z);
  const a=colors[biomes[i]],b=colors[biomes[i+1]],c=colors[biomes[i+GRID_SIZE]],d=colors[biomes[i+GRID_SIZE+1]];
  const tint=Math.max(0,Math.min(1,y/225));
  return [0,1,2].map(k=>((a[k]+(b[k]-a[k])*u)*(1-v)+(c[k]+(d[k]-c[k])*u)*v)*(1-.13*tint));
}

// Inspection locations; not permanent gameplay spawn points. Coordinates
// are in world metres, independent of frame rate and render distance.
export const OFFICIAL_SPAWNS = Object.freeze([
  {id:'south',name:'Orla sul',x:300,z:1820,yaw:Math.PI},
  {id:'center',name:'Parque central',x:460,z:300,yaw:0},
  {id:'west',name:'Litoral oeste',x:-2510,z:-180,yaw:-Math.PI/2},
  {id:'north',name:'Norte industrial',x:-350,z:-1900,yaw:0},
  {id:'northeast',name:'Encosta nordeste',x:2800,z:-1300,yaw:0},
  {id:'island',name:'Ilha sudoeste',x:-3300,z:1880,yaw:Math.PI/2}
]);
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
