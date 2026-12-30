// Sinalização declarativa por acesso, compartilhada por pintura e semáforo.
import { ROADS,JUNCTIONS,roadLength,pointOnSegment,pointOnRoad,sampleRoadRange,roadFootprints,ROAD_SAMPLE_STEP } from './world.js?v=0.0.175';
import { indexFootprints,ribbonPolygons,intersectConvex,isCovered } from './road-surface.js?v=0.0.175';
export const CROSSWALK_DEPTH=2.8;
export const STOP_GAP=1.0;
export const STOP_LINE_WIDTH=.22;
export const SIGNAL_TIMING=Object.freeze({green:15,yellow:3,allRed:1});

function nearestDistance(road,node){
  let best=Infinity,bestS=0,base=0;
  for(const segment of road.segments){
    const steps=Math.max(1,Math.ceil(segment.length/.5));
    let a=pointOnSegment(segment,0);
    for(let i=1;i<=steps;i++){
      const b=pointOnSegment(segment,segment.length*i/steps);
      const dx=b.x-a.x,dz=b.z-a.z;
      const t=Math.max(0,Math.min(1,((node.x-a.x)*dx+(node.z-a.z)*dz)/(dx*dx+dz*dz)));
      const distance=Math.hypot(node.x-a.x-t*dx,node.z-a.z-t*dz);
      if(distance<best){best=distance;bestS=base+(i-1+t)*segment.length/steps;}
      a=b;
    }
    base+=segment.length;
  }
  return {distance:best,s:bestS};
}
function band(road,nodeS,dir,from,to,left,right,id){
  const a=nodeS+dir*from,b=nodeS+dir*to;
  return ribbonPolygons(sampleRoadRange(road,Math.min(a,b),Math.max(a,b),ROAD_SAMPLE_STEP),left,right,id);
}
function clearOfOtherRoads(candidate,exclusions,roadId){
  for(const [key,cell] of indexFootprints(candidate)){
    const others=exclusions.get(key)?.entries??[];
    for(const entry of cell.entries)for(const other of others){
      if(other.roadId!==roadId&&intersectConvex(entry.polygon,other.polygon).length)return false;
    }
  }
  return true;
}
function atApproach(road,nodeS,dir,d){
  const {x,z,tx,tz}=pointOnRoad(road,nodeS+dir*d);
  return {x,z,tx,tz,ox:tx*dir,oz:tz*dir};
}
function positionSignal(road,nodeS,dir,d,roadIndex){
  // À direita de quem chega ao cruzamento, fora da área pavimentada.
  // Procura uma margem livre mesmo em encontros oblíquos.
  for(let along=0;along<=5;along+=.5){
    const p=atApproach(road,nodeS,dir,d+along);
    for(let margin=.85;margin<=2.85;margin+=.4){
      const across=road.width/2+margin;
      const x=p.x+p.oz*across,z=p.z-p.ox*across;
      if([[0,0],[.22,0],[-.22,0],[0,.22],[0,-.22]].every(([dx,dz])=>!isCovered(roadIndex,x+dx,z+dz)))
        return {x,z,ox:p.ox,oz:p.oz};
    }
  }
  return null;
}

export function createTrafficLayout(roads=ROADS,junctions=JUNCTIONS){
  const approaches=[],crosswalks=[],stopLines=[],masks=[],skipped=[];
  const exclusions=indexFootprints(roadFootprints(roads,.2,junctions));
  const roadIndex=indexFootprints(roadFootprints(roads,0,junctions));
  for(const node of junctions)for(const roadId of node.roads){
    const road=roads.find(r=>r.id===roadId);
    if(!road)continue;
    const length=roadLength(road),projection=nearestDistance(road,node);
    if(projection.distance>.6)continue;
    const s=projection.s;
    for(const dir of [-1,1]){
      if(!road.closed&&((dir<0&&s<.5)||(dir>0&&length-s<.5)))continue;
      const id=node.id+':'+roadId+':'+dir;
      const maxD=road.closed?20:Math.min(20,dir<0?s:length-s);
      const half=road.width/2;
      let center=null;
      // Faz a pintura inteira caber fora da área de conflito, em vez
      // de carimbar uma faixa arbitrária sobre o centro da junção.
      for(let d=half+CROSSWALK_DEPTH/2;d+CROSSWALK_DEPTH/2+STOP_GAP+STOP_LINE_WIDTH<maxD;d+=.25){
        const candidate=band(road,s,dir,d-CROSSWALK_DEPTH/2,d+CROSSWALK_DEPTH/2+STOP_GAP+STOP_LINE_WIDTH,-half+.18,half-.18,roadId);
        if(clearOfOtherRoads(candidate,exclusions,roadId)){center=d;break;}
      }
      if(center===null){skipped.push(id);continue;}
      const start=center-CROSSWALK_DEPTH/2,end=center+CROSSWALK_DEPTH/2;
      const span=road.width-.5;
      const stripeCount=Math.max(3,Math.floor(span/.68));
      const stripePitch=span/stripeCount;
      for(let i=0;i<stripeCount;i++){
        const left=-span/2+i*stripePitch+stripePitch*.25;
        crosswalks.push(...band(road,s,dir,start,end,left,left+stripePitch*.55,roadId));
      }
      const lineStart=end+STOP_GAP;
      // No sentido oposto a dir, a faixa direita fica na metade -dir.
      const left=dir>0?-half+.30:.12,right=dir>0?-.12:half-.30;
      stopLines.push(...band(road,s,dir,lineStart,lineStart+STOP_LINE_WIDTH,left,right,roadId));
      // Não deixa a pintura longitudinal atravessar o zebrado.
      masks.push(...band(road,s,dir,start-.22,end+.22,-half-.05,half+.05,'crosswalk:'+id));
      const point=atApproach(road,s,dir,center);
      const signal=positionSignal(road,s,dir,center,roadIndex);
      approaches.push({id,nodeId:node.id,roadId,dir,s,center,point,signal,crosswalkStart:start,crosswalkEnd:end,stopLine:lineStart});
    }
  }
  const junctionPlans=junctions.map((node,i)=>({
    id:node.id,groups:node.roads.filter(id=>approaches.some(a=>a.nodeId===node.id&&a.roadId===id)),offset:i*6,
  })).filter(plan=>plan.groups.length);
  return {approaches,crosswalks,stopLines,masks,junctionPlans,skipped};
}
// Semáforo do cruzamento: vias opostas da mesma rua podem avançar juntas.
// Cada outra via fica vermelha. Amarelo e intervalo de vermelho total.
export function phaseAt(plan,time,timing=SIGNAL_TIMING){
  if(plan.midblock){
    // 32 s de verde, 3 s de amarelo, 1 s de segurança e 12 s de travessia.
    const t=((time+plan.offset)%48+48)%48;
    if(t<32)return {group:plan.groups[0],state:'green'};
    if(t<35)return {group:plan.groups[0],state:'yellow'};
    if(t<36||t>=47)return {group:null,state:'red'};
    return {group:plan.groups[1],state:'green'};
  }
  const duration=timing.green+timing.yellow+timing.allRed;
  const cycle=duration*plan.groups.length;
  const t=((time+plan.offset)%cycle+cycle)%cycle;
  const group=plan.groups[Math.floor(t/duration)],local=t%duration;
  if(local<timing.green)return {group,state:'green'};
  if(local<timing.green+timing.yellow)return {group,state:'yellow'};
  return {group:null,state:'red'};
}
export function lightAt(plan,roadId,time,timing=SIGNAL_TIMING){
  const phase=phaseAt(plan,time,timing);
  return phase.group===roadId?phase.state:'red';
}



