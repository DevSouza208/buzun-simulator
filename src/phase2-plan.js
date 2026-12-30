// The approved concept plan is deliberately NOT added to the driving,
// collision, terrain or traffic graph until its grades and junctions are built.
import roadData from './phase2-roads-data.js?v=0.0.188';
import lotsA from './phase2-lots-data-0.js?v=0.0.188';
import lotsB from './phase2-lots-data-1.js?v=0.0.188';
import {PHASE2_DISTRICTS,PHASE2_FRONTAGE,PHASE2_ACCESS_SPAWNS} from './phase2-districts.js?v=0.0.188';
export {PHASE2_DISTRICTS,PHASE2_FRONTAGE,PHASE2_ACCESS_SPAWNS};
const decode=s=>new DataView(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
let plan;
export function getPhase2Plan(){
  if(plan)return plan;
  const roads=[],lots=[],data=decode(roadData);
  for(let i=0;i<data.byteLength;){
    const k=data.getUint8(i),n=data.getUint16(i+1,true);i+=3;
    const points=[];
    for(let j=0;j<n;j++,i+=4)points.push({x:data.getInt16(i,true)/4,z:data.getInt16(i+2,true)/4});
    roads.push({id:'phase2-road-'+roads.length,kind:['','collector','local','stub'][k],points});
  }
  for(const encoded of [lotsA,lotsB]){
    const data=decode(encoded);
    for(let i=0;i<data.byteLength;i+=16){
      const polygon=[];
      for(let j=0;j<16;j+=4)polygon.push({x:data.getInt16(i+j,true)/4,z:data.getInt16(i+j+2,true)/4});
      lots.push({id:'phase2-concept-'+lots.length,polygon});
    }
  }
  const parks=[[-340,-385,22,13],[370,-323,22,14],[567,-453,24,16],[-366,-725,25,16],
    [220,-800,22,16],[686,-780,28,18],[-682,-650,17,27],[124,-130,18,22]].map(([x,z,rx,rz])=>({x,z,rx,rz}));
  return plan={roads,lots,parks,districts:PHASE2_DISTRICTS,frontage:PHASE2_FRONTAGE,status:'concept'};
}
