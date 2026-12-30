import {suburbContains,hillContains,encostaContains} from './suburb.js?v=0.0.188';
import {newAvenueDistance} from './canal-avenues.js?v=0.0.188';
import {diagonalDistance} from './diagonal.js?v=0.0.188';
import {AXIS,LENGTH} from './boulevard.js?v=0.0.188';
import {officialElevation,coastDistance,isOfficialSand} from './official-map.js?v=0.0.188';
export const ZONES=Object.freeze({water:0,external:1,rock:2,industrial:3,residential:4,urban:5,park:6,grass:7,skate:8,special:9,cemetery:10,amusement:11,beach:12});
export function urbanZoneAt(x,z){
  if(coastDistance(x,z)<=0)return ZONES.water;
  if(isOfficialSand(x,z))return ZONES.beach;
  if(diagonalDistance(x,z)<51||newAvenueDistance(x,z)<43)return ZONES.urban;
  if(Math.abs(x-AXIS)<36&&z<=0&&z>=-LENGTH-20)return ZONES.urban;
  if(Math.abs(x)<800&&z>=-43&&z<=0)return ZONES.urban;
  if(suburbContains(x,z)||hillContains(x,z)||encostaContains(x,z))return ZONES.residential;
  if(x>-735&&x<822&&z<=-36&&z>=-163)return ZONES.residential;
  return ZONES.external;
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



