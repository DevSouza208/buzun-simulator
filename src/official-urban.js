import {reserve} from './coastal-plan.js?v=0.0.100';
import {officialElevation,coastDistance,isOfficialSand} from './official-map.js?v=0.0.100';
export const ZONES=Object.freeze({water:0,external:1,rock:2,industrial:3,residential:4,urban:5,park:6,grass:7,skate:8,special:9,cemetery:10,amusement:11,beach:12});
export function urbanZoneAt(x,z){
  if(coastDistance(x,z)<=0)return ZONES.water;
  if(isOfficialSand(x,z))return ZONES.beach;
  if(x< -909||x>900||z< -630||z>828)return x>940&&z< -620?ZONES.rock:ZONES.grass;
  const site=reserve(x,z);
  if(site)return ZONES[site];
  if(z< -400&&x>110)return ZONES.industrial;
  if((x> -310&&x<430&&z> -290&&z<282)||z>723)return ZONES.urban;
  return ZONES.residential;
}
export function isBuildingZone(zone){return zone===ZONES.industrial||zone===ZONES.residential||zone===ZONES.urban;}
export function officialDistrictAt(x,z,roadKind='local'){
  const zone=urbanZoneAt(x,z);
  if(zone===ZONES.industrial)return 'industrial';
  if(zone===ZONES.residential)return 'residential';
  if(zone!==ZONES.urban)return null;
  return 'commercial';
}
export const urbanBaseElevation=officialElevation;
