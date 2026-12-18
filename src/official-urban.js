import {URBAN_GRID_SIZE,URBAN_HEIGHT_RLE,URBAN_ZONE_RLE} from './official-urban-data.js?v=0.0.32';
import {officialElevation,officialBiome,BIOMES,HALF_MAP,MAP_SIZE,coastDistance,isOfficialSand,constrainCoast} from './official-map.js?v=0.0.32';

export const ZONES=Object.freeze({water:0,external:1,rock:2,industrial:3,residential:4,urban:5,park:6,grass:7,skate:8,special:9,cemetery:10,amusement:11,beach:12});
function decode(encoded){
  const input=atob(encoded),out=new Uint8Array(URBAN_GRID_SIZE**2);let offset=0;
  for(let i=0;i<input.length;i+=2){const n=input.charCodeAt(i);out.fill(input.charCodeAt(i+1),offset,offset+n);offset+=n;}
  if(offset!==out.length)throw Error('Dados urbanos inválidos.');return out;
}
const grid=decode(URBAN_HEIGHT_RLE),zones=decode(URBAN_ZONE_RLE),step=MAP_SIZE/(URBAN_GRID_SIZE-1);
const clamp01=v=>Math.max(0,Math.min(1,v));
const coord=v=>Math.max(0,Math.min(URBAN_GRID_SIZE-1,(v+HALF_MAP)/step));
export function urbanZoneAt(x,z){
  if(Math.abs(x)>HALF_MAP||Math.abs(z)>HALF_MAP)return ZONES.external;
  if(coastDistance(x,z)<=0)return ZONES.water;
  if(isOfficialSand(x,z))return ZONES.beach;
  return zones[Math.round(coord(z))*URBAN_GRID_SIZE+Math.round(coord(x))];
}
export function isBuildingZone(zone){return zone===ZONES.industrial||zone===ZONES.residential||zone===ZONES.urban;}
export function officialDistrictAt(x,z,roadKind='local'){
  const zone=urbanZoneAt(x,z);
  if(zone===ZONES.industrial)return 'industrial';
  if(zone===ZONES.residential)return 'residential';
  if(zone!==ZONES.urban)return null;
  // The island and northeastern cul-de-sac remain residential. Denser
  // white urban blocks around central park favor mixed-use frontage.
  if(x<-1950||x>1935&&z<-375)return 'residential';
  const central=x>-1237.5&&x<1725&&z>-787.5&&z<1087.5;
  if(central&&(Math.abs(x-465)<480||roadKind==='avenue'))return 'commercial';
  if(roadKind==='avenue'&&z<750)return 'commercial';
  return 'residential';
}
export function urbanBaseElevation(x,z){
  const original=officialElevation(x,z);
  if(original<=0||officialBiome(x,z)===BIOMES.mountain)return original;
  const gx=coord(x),gz=coord(z),ix=Math.min(URBAN_GRID_SIZE-2,Math.floor(gx)),iz=Math.min(URBAN_GRID_SIZE-2,Math.floor(gz)),u=gx-ix,v=gz-iz;
  const i=iz*URBAN_GRID_SIZE+ix,a=grid[i],b=grid[i+1],c=grid[i+URBAN_GRID_SIZE],d=grid[i+URBAN_GRID_SIZE+1];
  const h=(a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v-20;
  const f=clamp01(original/4),w=f*f*(3-2*f);
  return constrainCoast(x,z,original+(Math.max(.12,h)-original)*w);
}
