import {plazaArmAngle,plazaTrajectory,LUZ_ROUNDABOUT} from './plaza-roundabout.js?v=0.0.186';
// Pure traffic network and bounded simulator. Distances are world metres;
// limits are authored in dashboard km/h, converted to metric m/s.
import {pointAtRoad,TRAFFIC_LIMITS} from './official-roads.js?v=0.0.186';
import {chunkAt,chunkKey} from './chunks.js?v=0.0.186';
import {pointInConvex,intersectConvex} from './road-surface.js?v=0.0.186';
import {rectangle} from './city-layout.js?v=0.0.186';
import {lightAt} from './traffic.js?v=0.0.186';
import {gameKphToWorldKph,worldKphToGameKph,TRAVEL_SCALE} from './driving.js?v=0.0.186';

import {collisionBody,bodyPosition,resolveVehicleContact} from './vehicle-collision.js?v=0.0.186';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const world=kph=>gameKphToWorldKph(kph)/3.6;
const TURN_GRIP=3.8*TRAVEL_SCALE**2,TURN_BRAKE=3.8*TRAVEL_SCALE;
const CAR_LENGTH=3.8,CAR_WIDTH=1.78,FIXED=.1;
const SIGNAL_LEAD=.9,CHANGE_DURATION=2.4;
export {TRAFFIC_LIMITS};
const scaledDriverProfile=p=>({...p,accel:p.accel*TRAVEL_SCALE,brake:p.brake*TRAVEL_SCALE});
export const DRIVER_PROFILES=Object.freeze([
  {name:'prudente',factor:.83,headway:1.1,accel:3,brake:5},
  {name:'comum',factor:.95,headway:.8,accel:4,brake:6},
  {name:'impaciente',factor:1,headway:.62,accel:4.8,brake:7},
  {name:'profissional',factor:.88,headway:1,accel:3.6,brake:5.5},
]);
export function lanePose(lane,t){
  if(lane.kind==='turn'){
    const s=clamp(t,0,lane.length),a=lane.points;
    let lo=0,hi=a.length-1;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(a[mid].s<=s)lo=mid;else hi=mid;}
    const u=clamp((s-a[lo].s)/(a[hi].s-a[lo].s||1),0,1);
    const x=mix(a[lo].x,a[hi].x,u),z=mix(a[lo].z,a[hi].z,u);
    const tx=mix(a[lo].tx,a[hi].tx,u),tz=mix(a[lo].tz,a[hi].tz,u),len=Math.hypot(tx,tz)||1;
    return {x,z,tx:tx/len,tz:tz/len,yaw:Math.atan2(tx,-tz)};
  }
  const s=lane.startS+lane.dir*clamp(t,0,lane.length),p=pointAtRoad(lane.road,s),d=lane.offset;
  const tx=p.tx*lane.dir,tz=p.tz*lane.dir;
  return {x:p.x-p.tz*d,z:p.z+p.tx*d,tx,tz,yaw:Math.atan2(tx,-tz)};
}
function asphaltAt(network,x,z){
  const c=chunkAt(x,z);
  return (network.asphalt.get(chunkKey(c.x,c.z))??[]).some(e=>pointInConvex(e.polygon,x,z));
}
function roundaboutConnector(network,a,b,node){
  const from=lanePose(a,a.length),to=lanePose(b,0);
  const armAngle=(lane)=>{
    const atStart=lane.road.a===node.id;
    return plazaArmAngle(pointAtRoad(lane.road,atStart?LUZ_ROUNDABOUT.approach:lane.road.length-LUZ_ROUNDABOUT.approach));
  };
  const index=a.road.lanes===3?a.index:a.index+1;
  const points=plazaTrajectory(from,to,armAngle(a),armAngle(b),index,(x,z)=>asphaltAt(network,x,z));
  if(!points)return null;
  const limit=world(30);
  for(const p of points)p.limit=Math.min(limit,Math.sqrt(TURN_GRIP/Math.max(.003,p.curvature)));
  for(let i=points.length-2;i>=0;i--){
    const p=points[i],q=points[i+1];p.limit=Math.min(p.limit,Math.sqrt(q.limit**2+2*TURN_BRAKE*(q.s-p.s)));
  }
  const duration=points.slice(1).reduce((sum,p,i)=>sum+(p.s-points[i].s)/Math.max(1,(p.limit+points[i].limit)/2),0);
  return {id:'roundabout:'+a.id+'>'+b.id,kind:'turn',node:node.id,roundabout:true,laneIndex:index,points,
    length:points.at(-1).s,turn:0,limit,entryLimit:points[0].limit,duration,next:[{to:b,turn:0}]};
}
function connector(network,a,b,node,turn){
  const from=lanePose(a,a.length),to=lanePose(b,0),span=dist(from,to);
  // Try several tangent lengths; accept only a path entirely on asphalt.
  for(const ratio of (node.turnaround?[.67,.72,.82,.9,1.15,.6,.46,.32,1.45]:[.46,.32,.60,.82,.18])){
    const h=Math.max(node.turnaround?5:3,span*ratio),c={x:from.x+from.tx*h,z:from.z+from.tz*h},d={x:to.x-to.tx*h,z:to.z-to.tz*h};
    const points=[],n=Math.max(node.turnaround?36:12,Math.ceil(span/1.3));let length=0,valid=true;
    for(let i=0;i<=n;i++){
      const t=i/n,u=1-t,x=u*u*u*from.x+3*u*u*t*c.x+3*u*t*t*d.x+t*t*t*to.x,z=u*u*u*from.z+3*u*u*t*c.z+3*u*t*t*d.z+t*t*t*to.z;
      const dx=3*u*u*(c.x-from.x)+6*u*t*(d.x-c.x)+3*t*t*(to.x-d.x),dz=3*u*u*(c.z-from.z)+6*u*t*(d.z-c.z)+3*t*t*(to.z-d.z),l=Math.hypot(dx,dz)||1,tx=dx/l,tz=dz/l;
      if(![-.76,0,.76].every(k=>asphaltAt(network,x-tz*k,z+tx*k))){valid=false;break;}
      if(node.turnaround&&![-1.9,1.9].every(f=>[-.89,.89].every(k=>{
        const px=x+tx*f-tz*k,pz=z+tz*f+tx*k;
        return asphaltAt(network,px,pz)&&(!node.clear||node.clear(px,pz));
      }))){valid=false;break;}
      let curvature=0;
      if(i){const prev=points.at(-1),step=dist(prev,{x,z});length+=step;
        curvature=Math.acos(clamp(prev.tx*tx+prev.tz*tz,-1,1))/Math.max(.1,step);
        prev.curvature=Math.max(prev.curvature,curvature);}
      points.push({x,z,tx,tz,s:length,curvature});
    }
    if(valid&&length>1){
      const limit=Math.min(a.limit,b.limit,world(node.turnaround?15:turn?25:40));
      // Brake for the tight part of the curve, not for its entire length.
      // A long junction must clear even if one short corner is sharp.
      for(const p of points)p.limit=Math.min(limit,Math.sqrt(TURN_GRIP/Math.max(.003,p.curvature)));
      for(let i=points.length-2;i>=0;i--){
        const p=points[i],q=points[i+1];
        p.limit=Math.min(p.limit,Math.sqrt(q.limit**2+2*TURN_BRAKE*(q.s-p.s)));
      }
      const duration=points.slice(1).reduce((sum,p,i)=>sum+(p.s-points[i].s)/Math.max(1,(p.limit+points[i].limit)/2),0);
      return {id:'turn:'+a.id+'>'+b.id,kind:'turn',node:node.id,points,length,turn,limit,entryLimit:points[0].limit,duration,next:[{to:b,turn:0}]};
    }
  }
  return null;
}
export function buildTrafficGraph(network){
  const lanes=[],byRoad=new Map(),incoming=new Map(),outgoing=new Map(),turns=[],spawnPoints=[];
  const splits=new Map();
  for(const road of network.roads.filter(r=>r.oneWay))for(const link of [road.from,road.to]){
    if(!link)continue;
    if(!splits.has(link.roadId))splits.set(link.roadId,[]);
    splits.get(link.roadId).push(link.s);
  }
  for(const r of network.medianTurnarounds??[]){
    if(!splits.has(r.roadId))splits.set(r.roadId,[]);
    splits.get(r.roadId).push(...r.stations.map(a=>a.s));
  }
  function add(map,key,item){if(!map.has(key))map.set(key,[]);map.get(key).push(item);}
  const trafficRoads=network.roads.filter(r=>!r.hillInfill).flatMap(r=>{
    const junctions=(network.trafficJunctions??[]).filter(j=>j.roadId===r.id).sort((a,b)=>a.s-b.s);
    if(!junctions.length)return [r];
    const pieces=[];let a=r.a,start=r.markStart;
    for(const j of junctions){pieces.push({...r,a,b:j.nodeId,markStart:start,markEnd:j.s-j.gap,trafficId:r.id+'@'+pieces.length});a=j.nodeId;start=j.s+j.gap;}
    pieces.push({...r,a,b:r.b,markStart:start,markEnd:r.markEnd,trafficId:r.id+'@'+pieces.length});
    return pieces;
  });
  for(const r of trafficRoads){
    const low=clamp(r.markStart,0,r.length),high=clamp(r.markEnd,low,r.length);
    if(high-low<3)continue;
    for(const dir of r.oneWay?[1]:[1,-1]){
      // A ramp may join just inside the outbound crosswalk marking. Let
      // the outbound lane begin at that merge, without moving the incoming stop line.
      const joins=network.roads.filter(q=>q.oneWay&&q.to?.roadId===r.id&&q.to.dir===dir).map(q=>q.to.s).filter(s=>s>=low-10&&s<=high+10);
      const start=dir===1?Math.min(low,...joins):Math.max(high,...joins),end=dir===1?high:low;
      const positions=[...new Set(splits.get(r.id)??[])].filter(s=>s>Math.min(start,end)+1&&s<Math.max(start,end)-1).sort((a,b)=>dir*(a-b));
      const stations=[start,...positions,end];
      for(let index=0;index<r.lanes;index++){
        let previous;
        const width=r.oneWay?r.width:r.laneWidth??r.width/(2*r.lanes);
        const offset=r.oneWay?0:dir*(r.width/2-(r.lanes-index-.5)*width);
        for(let j=1;j<stations.length;j++){
          const startS=stations[j-1],endS=stations[j],length=Math.abs(endS-startS);
          const lane={id:(r.trafficId??r.id)+':'+dir+':'+index+':'+j,kind:'lane',road:r,dir,index,startS,endS,length,offset,
            limit:world(TRAFFIC_LIMITS[r.kind]??30),next:[],humps:[],crosswalkSignals:[]};
          for(const h of network.humps??[])if(h.roadId===r.id&&h.s>=Math.min(startS,endS)&&h.s<=Math.max(startS,endS))lane.humps.push((h.s-startS)*dir);
          for(const c of network.midblockCrossings??[]){
            if(c.roadId!==r.id||c.control!=='signal')continue;
            const stopS=c.approaches.find(a=>a.dir===dir)?.stopS;
            const t=(stopS-startS)*dir-CAR_LENGTH/2-.35;
            if(t>=0&&t<length&&(c.s-startS)*dir<length)
              lane.crosswalkSignals.push({id:c.id,plan:c.plan,group:c.group,t});
          }
          lane.crosswalkSignals.sort((a,b)=>a.t-b.t);
          if(Number.isFinite(r.stopS)&&r.stopS>=Math.min(startS,endS)&&r.stopS<=Math.max(startS,endS))lane.stopAt=(r.stopS-startS)*dir;
          if(Number.isFinite(r.yieldS)&&r.yieldS>=Math.min(startS,endS)&&r.yieldS<=Math.max(startS,endS))lane.yieldAt=(r.yieldS-startS)*dir;
          lanes.push(lane);add(byRoad,r.id,lane);
          if(previous)previous.next.push({to:lane,turn:0});
          else if(!r.oneWay||r.entranceRamp)add(outgoing,dir===1?r.a:r.b,lane);
          previous=lane;
          if(!r.oneWay&&j===stations.length-1)add(incoming,dir===1?r.b:r.a,lane);
          // Only spawn away from junctions and merge transitions.
          if(!r.oneWay)for(let t=14;t<length-10;t+=22)spawnPoints.push({lane,t,...lanePose(lane,t)});
        }
      }
    }
  }
  const plans=new Map(network.plans.map(p=>[p.id,p]));
  for(const node of network.nodes){
    if(node.merge)continue;
    const ins=incoming.get(node.id)??[],outs=outgoing.get(node.id)??[];
    for(const a of ins){
      const approach=network.approaches.find(p=>p.nodeId===node.id&&p.road.id===a.road.id&&(p.dir==null||p.dir===a.dir));
      a.signal=approach?.groupId?{plan:plans.get(node.id),group:approach.groupId}:null;
      if(node.roundabout){
        for(const road of node.roads){
          const exits=outs.filter(b=>b.road.id===road.id);
          const desired=Math.round(a.index*(road.lanes-1)/Math.max(1,a.road.lanes-1));
          for(const b of exits.sort((x,y)=>Math.abs(x.index-desired)-Math.abs(y.index-desired))){
            const path=roundaboutConnector(network,a,b,node);
            if(path){turns.push(path);a.next.push({to:path,turn:0,optional:road.id===a.road.id});break;}
          }
        }
        continue;
      }
      if(node.turnaround){
        // Prefer the wider turning radius, keeping the opposing exit lane.
        // All incoming lanes must be able to leave the temporary endpoint.
        for(const b of [...outs].sort((x,y)=>y.index-x.index)){
          if(a.road!==b.road||a.dir===b.dir)continue;
          const path=connector(network,a,b,node,-1);
          if(path){path.uturn=true;turns.push(path);a.next.push({to:path,turn:-1});break;}
        }
        continue;
      }
      for(const b of outs){
        if(a.road===b.road)continue; // no unmarked U-turns inside junctions
        const p=lanePose(a,a.length),q=lanePose(b,0),angle=Math.atan2(p.tx*q.tz-p.tz*q.tx,p.tx*q.tx+p.tz*q.tz);
        const turn=Math.abs(angle)<.32?0:Math.sign(angle);
        // Use appropriate turning lanes; preserve all legitimate movements.
        if(turn>0&&(a.index!==a.road.lanes-1||b.index!==b.road.lanes-1))continue;
        if(turn<0&&(a.index!==0||b.index!==0))continue;
        if(!turn&&b.index!==Math.min(a.index,b.road.lanes-1))continue;
        const path=connector(network,a,b,node,turn);
        if(path){turns.push(path);a.next.push({to:path,turn});}
      }
      // A middle lane cannot become a dead end just because the junction
      // lacks a straight road. Prefer the least severe paved movement.
      if(!a.next.length&&node.roads.length>1){
        const p=lanePose(a,a.length),candidates=outs.filter(b=>b.road!==a.road).map(b=>{
          const q=lanePose(b,0),angle=Math.atan2(p.tx*q.tz-p.tz*q.tx,p.tx*q.tx+p.tz*q.tz);
          return {b,angle,score:Math.abs(angle)+.22*Math.abs(a.index-b.index)};
        }).sort((a,b)=>a.score-b.score);
        for(const {b,angle} of candidates){
          const turn=Math.abs(angle)<.32?0:Math.sign(angle),path=connector(network,a,b,node,turn);
          if(path){turns.push(path);a.next.push({to:path,turn});break;}
        }
      }
    }
  }
  for(const r of network.roads.filter(r=>r.oneWay)){
    const slip=byRoad.get(r.id)?.[0],f=r.from,t=r.to;
    if(!slip||!t)continue;
    const from=f&&(byRoad.get(f.roadId)??[]).find(l=>l.dir===f.dir&&l.index===l.road.lanes-1&&Math.abs(l.endS-f.s)<.01);
    const to=(byRoad.get(t.roadId)??[]).find(l=>l.dir===t.dir&&l.index===l.road.lanes-1&&Math.abs(l.startS-t.s)<.01);
    if(to&&(from||r.entranceRamp)){if(from)from.next.push({to:slip,turn:1,diverge:true});slip.next.push({to,turn:0,merge:true});}
  }
  for(const r of network.medianTurnarounds??[]){
    const siblings=byRoad.get(r.roadId)??[],road=siblings[0]?.road;
    if(!road)continue;
    const center=pointAtRoad(road,r.s);
    const node={id:r.id,turnaround:true,clear:(x,z)=>Math.abs((x-center.x)*center.tx+(z-center.z)*center.tz)<r.half-.35};
    for(const {dir,s} of r.stations){
      const from=siblings.find(l=>l.dir===dir&&l.index===0&&Math.abs(l.endS-s)<.01);
      const to=siblings.find(l=>l.dir===-dir&&l.index===0&&Math.abs(l.startS-s)<.01);
      if(!from||!to)continue;
      const path=connector(network,from,to,node,-1);
      if(path){path.uturn=true;path.median=true;turns.push(path);from.next.push({to:path,turn:-1,optional:true});}
    }
  }
  // Conflicting centreline envelopes cannot occupy a junction together.
  // Independent movements (e.g. opposite straight lanes) may proceed.
  for(const path of turns)path.conflicts=new Set();
  for(let i=0;i<turns.length;i++)for(let j=i+1;j<turns.length;j++){
    const a=turns[i],b=turns[j];if(a.node!==b.node)continue;
    if(a.points.some(p=>b.points.some(q=>Math.abs(p.x-q.x)<3.2&&Math.abs(p.z-q.z)<3.2&&dist(p,q)<3.2))){
      a.conflicts.add(b.id);b.conflicts.add(a.id);
    }
  }
  // Cache adjacent lanes once; the simulation never searches the whole graph per tick.
  for(const lane of lanes)lane.adjacent=(byRoad.get(lane.road.id)??[]).filter(q=>q.dir===lane.dir&&q.startS===lane.startS&&q.endS===lane.endS&&Math.abs(q.index-lane.index)===1&&q.next.length);
  const recoveryPoints=[];
  for(const lane of [...lanes,...turns]){
    for(let t=2;t<lane.length-1;t+=4)recoveryPoints.push({lane,t,...lanePose(lane,t)});
  }
  return {lanes,turns,spawnPoints,byRoad,network,recoveryPoints};
}
const occupied=(a,b,padding=0)=>{
  if(dist(a,b)>5+padding)return false;
  const av=a.vehicle,bv=b.vehicle;
  return intersectConvex(rectangle(a.x,a.z,-a.yaw,av?.width??CAR_WIDTH,(av?.length??CAR_LENGTH)+padding),
    rectangle(b.x,b.z,-b.yaw,bv?.width??CAR_WIDTH,(bv?.length??CAR_LENGTH)+padding)).length>0;
};
export function createTrafficSimulation(graph,{maxCars=24,random=Math.random}={}){
  const cars=[];let serial=0,time=0,acc=0,spawnClock=1,pendingImpact=0;
  const movement=e=>e?.to.kind==='turn'?e.to.next[0]?.to.road.id:e?.to.road.id;
  function choose(car){
    const all=car.lane.next,live=all.filter(e=>e.to.kind==='turn'?e.to.next[0]?.to.next.length:e.to.next.length),list=live.length?live:all;
    const normal=list.filter(e=>!e.optional),optional=list.filter(e=>e.optional);
    const choices=optional.length&&normal.length?(random()<.14?optional:normal):list;
    car.planned=choices.length?choices[Math.floor(random()*choices.length)]:null;
    car.intent=null;car.approachAt=null;car.prepared=false;car.signalCheck=null;car.crosswalkCheck=null;
    return car.planned;
  }
  function pose(car){
    const p=lanePose(car.lane,car.t);
    if(car.change){
      const q=lanePose(car.change.to,car.t),u=clamp(car.change.elapsed/car.change.duration,0,1),f=u*u*(3-2*u);
      const lateral=6*u*(1-u)/car.change.duration*(car.change.to.offset-car.lane.offset)*car.lane.dir;
      return {...p,x:mix(p.x,q.x,f),z:mix(p.z,q.z,f),yaw:Math.atan2(p.tx*Math.max(3,car.speed)-p.tz*lateral,-(p.tz*Math.max(3,car.speed)+p.tx*lateral))};
    }
    return p;
  }
  function addCar(lane,t,speed=0){
    const car={id:++serial,lane,t,speed,profile:scaledDriverProfile(DRIVER_PROFILES[Math.floor(random()*DRIVER_PROFILES.length)]),color:Math.floor(random()*8),decision:3+random()*7,signal:0,braking:false,planned:null,change:null,stalled:0,stopTimer:0,stopSatisfied:false,intent:null,approachAt:null,prepared:false,cooldown:0,health:100};
    Object.assign(car,pose(car));car.prev={x:car.x,z:car.z,yaw:car.yaw};choose(car);cars.push(car);return car;
  }
  function remove(i){cars.splice(i,1);}
  function clear(){cars.length=0;acc=0;spawnClock=1;pendingImpact=0;}
  function safeGap(car,p,player,range=9){
    return !cars.some(o=>o!==car&&dist(o,p)<range)&&(!player||dist(player,p)>range);
  }
  function speedAlong(o,p,player){
    return (o===player?world((o.speed??0)*3.6):o.speed??0)*Math.cos((o.yaw??p.yaw)-p.yaw);
  }
  function mergeCommitted(car){
    return car.lane.road?.oneWay&&car.stopSatisfied&&car.t>(car.lane.stopAt??Infinity)-2.55;
  }
  function gapInfo(car,lane,t,player){
    const p=lanePose(lane,t),info={front:Infinity,frontSpeed:lane.limit,rear:Infinity,rearSpeed:0};
    for(const o of [...cars,player]){
      if(!o||o===car)continue;
      // A ramp that has already obtained the merge reservation must be
      // allowed to clear it; approaching mainline cars yield only until
      // it finishes, rather than both stopping nose-to-nose.
      if(o!==player&&!o.crash&&lane===car.lane&&mergeCommitted(car)&&o.lane.kind==='turn'&&o.lane.next[0]?.to===car.planned?.to)continue;
      const dx=o.x-p.x,dz=o.z-p.z;
      if(Math.abs(dx)>120||Math.abs(dz)>120)continue;
      let along=dx*p.tx+dz*p.tz,side=Math.abs(dx*p.tz-dz*p.tx);
      // On a split street, use actual stations only for the same directed
      // lane. Nearby unrelated vehicles are obstacles only locally, never
      // invisible leaders tens of metres down a projected tangent.
      if(o!==player&&!o.crash){
        const own=o.change?.to===lane?lane:o.lane;
        if(own===lane){along=o.t-t;side=0;}
        else if(own.kind==='lane'&&lane.kind==='lane'&&own.road===lane.road&&own.dir===lane.dir&&own.index===lane.index){
          along=(own.startS-lane.startS)*lane.dir+o.t-t;side=0;
        }else if(lane.next.some(e=>e.to===own)&&(!car.planned||car.lane!==lane||car.planned.to===own)){
          along=lane.length-t+o.t;side=0;
        }else if(own.next.some(e=>e.to===lane)&&o.planned?.to===lane){
          along=-(own.length-o.t+t);side=0;
        }else if(Math.abs(along)>7)continue;
      }
      if(side>2.0)continue;
      const gap=Math.abs(along)-(CAR_LENGTH+(o.vehicle?.length??CAR_LENGTH))/2;
      const v=o.crash?o.crash.vx*p.tx+o.crash.vz*p.tz:speedAlong(o,p,player);
      if(along>=0&&gap<info.front){info.front=gap;info.frontSpeed=v;}
      else if(along<0&&gap<info.rear){info.rear=gap;info.rearSpeed=v;}
    }
    return info;
  }
  function entryFree(car,lane,player,range=8,yieldToRear=false){
    const g=gapInfo(car,lane,0,player);
    return g.front>range-3&&(!yieldToRear||g.rear>Math.max(2,(g.rearSpeed-car.speed)*1.4));
  }
  function signalState(car,signalTime){
    const light=car.lane.signal;return light?.plan?lightAt(light.plan,light.group,signalTime):'green';
  }
  // Read the light at the last comfortable braking point, not on the
  // crosswalk. A green decision survives yellow, but never a red entry.
  // If a queue/obstacle forces the driver to stop, the decision expires.
  function checkLight(car,signalTime,player){
    const lane=car.lane,edge=car.planned;
    if(!lane.signal?.plan||edge?.to.kind!=='turn'){car.signalCheck=null;return;}
    const state=signalState(car,signalTime),remain=lane.length-car.t;
    const checkDistance=Math.max(14,car.speed**2/(2*car.profile.brake)+car.speed*.45+3);
    if(car.signalCheck?.edge!==edge)car.signalCheck=null;
    if(state==='red'||state==='yellow'&&car.speed<.5){car.signalCheck=null;return;}
    if(state==='green'&&remain<=checkDistance&&car.speed>.5&&allowed(car,edge,signalTime,player,true))
      car.signalCheck={edge,go:true};
  }
  function allowed(car,edge,signalTime,player,predict=false){
    if(!edge)return false;
    const path=edge.to;
    if(path.kind==='turn'){
      const state=signalState(car,signalTime);
      if(state==='red'||state==='yellow'&&!(car.signalCheck?.edge===edge&&car.signalCheck.go))return false;
      const arrival=predict&&car.speed>1?Math.max(0,car.lane.length-car.t-8)/car.speed:0;
      if(cars.some(o=>{
        if(o===car||o.lane.kind!=='turn'||o.lane.node!==path.node)return false;
        const clearance=o.lane===path?Math.max(11,car.speed*.8)-o.t:path.conflicts.has(o.lane.id)?o.lane.length-o.t:0;
        if(clearance<=0)return false;
        // Anticipate moving traffic clearing the junction by our arrival.
        // At the actual entrance always require real clearance.
        return !arrival||o.crash||o.speed<1||clearance/o.speed+1>arrival;
      }))return false;
      // At unsignalized junctions, use arrival order; simultaneous arrivals
      // favour through/right movements over left turns. One ordering avoids
      // two drivers yielding forever. Only cars with a usable exit contend.
      if(!car.lane.signal?.plan){
        const rank=c=>c.planned?.turn<0?1:0;
        const arrival=c=>Math.floor((c.approachAt??time)*2);
        if(cars.some(o=>{
          const other=o.planned?.to;
          if(o===car||o.crash||o.approachAt===null||other?.kind!=='turn'||other.node!==path.node||
            !(other===path||path.conflicts.has(other.id)))return false;
          if(signalState(o,signalTime)==='red'||!entryFree(o,other.next[0].to,player,9))return false;
          return arrival(o)<arrival(car)||arrival(o)===arrival(car)&&(rank(o)<rank(car)||rank(o)===rank(car)&&o.id<car.id);
        }))return false;
      }
      if(player&&dist(player,path.points[0])<path.length+5&&path.points.some(p=>dist(p,player)<2.6))return false;
      // Don't enter a blocked intersection: leave room on its exit lane.
      const exit=path.next[0]?.to;
      if(exit&&!entryFree(car,exit,player,9))return false;
      if(path.median&&exit){
        const gap=gapInfo(car,exit,0,player);
        const crossingTime=(path.duration??path.length/Math.max(2,path.limit))+2;
        if(gap.rear<Math.max(9,gap.rearSpeed*crossingTime))return false;
      }
    }else{
      if(edge.diverge&&!entryFree(car,path,player,6))return false;
      if(edge.merge){
        if(Number.isFinite(car.lane.stopAt)&&!car.stopSatisfied)return false;
        const committed=mergeCommitted(car);
        if(!entryFree(car,path,player,8,!committed))return false;
        if(car.lane.road.entranceRamp){
          // Check the rear gap before the ramp reaches the through lane,
          // accounting for the remaining travel time. No mandatory stop.
          const gap=gapInfo(car,path,0,player);
          const seconds=Math.min(5,Math.max(0,car.lane.length-car.t)/Math.max(6,car.speed));
          if(gap.rear<Math.max(7,gap.rearSpeed*(seconds+1.15)))return false;
        }
        if(committed)return true;
        // The alça yields to a vehicle already crossing the signalized
        // intersection into the same lane, not the other way round.
        if(cars.some(o=>{
          if(o===car||o.crash)return false;
          if(o.lane.kind==='turn'&&o.lane.next[0]?.to===path)
            return true;
          const turn=o.planned?.to;
          return turn?.kind==='turn'&&turn.next[0]?.to===path&&signalState(o,signalTime)!=='red'&&
            o.lane.length-o.t<Math.max(14,o.speed*1.4);
        }))return false;
      }
      if(car.lane.kind==='turn'&&cars.some(o=>o!==car&&!o.crash&&mergeCommitted(o)&&o.planned?.to===path))return false;
      if(cars.some(o=>o!==car&&o.lane.median&&o.lane.next[0]?.to===path))return false;
    }
    return true;
  }
  function laneChangeSafe(car,to,player){
    const g=gapInfo(car,to,car.t,player),v=car.speed;
    return g.front>Math.max(5,v*.55+(v-g.frontSpeed)*1.6)&&
      g.rear>Math.max(5,g.rearSpeed*.5+(g.rearSpeed-v)*1.9);
  }
  function decide(car,player,signalTime){
    const l=car.lane,remain=l.length-car.t,adj=l.adjacent??[];
    if(l.kind!=='lane'||l.road.oneWay||car.change||car.intent||car.cooldown>0||!adj.length)return;
    if(remain<Math.max(28,car.speed*(CHANGE_DURATION+SIGNAL_LEAD+1)))return;
    if(car.t<8||l.crosswalkSignals?.some(c=>c.t>=car.t&&c.t-car.t<Math.max(65,car.speed*4)))return;
    let to=null,edge=null;
    // Pick only the immediate manoeuvre, never a destination or full route.
    // Plan one junction ahead and keep the chosen manoeuvre while changing.
    if(!car.prepared&&remain<Math.max(160,l.limit*8.5)){
      car.prepared=true;
      const alternatives=adj.flatMap(q=>q.next.filter(e=>e.to.kind==='turn'||e.to.road.oneWay).map(e=>({q,e})));
      const distinct=alternatives.filter(({e})=>movement(e)!==movement(car.planned));
      if(distinct.length&&random()<.45){
        const pick=distinct[Math.floor(random()*distinct.length)];to=pick.q;edge=pick.e;
      }
    }
    if(!to){
      const own=gapInfo(car,l,car.t,player);
      const blocked=own.front<Math.max(32,car.speed*2.4+car.speed**2/(2*car.profile.brake))&&own.frontSpeed<l.limit*car.profile.factor*.7;
      // Don't overtake a normal queue waiting for a signal, hump or junction.
      if(remain<Math.max(65,car.speed*4)||l.humps.some(h=>h>car.t&&h-car.t<45))return;
      const candidates=adj.map(q=>({q,e:q.next.find(e=>movement(e)===movement(car.planned)&&e.turn===car.planned?.turn),g:gapInfo(car,q,car.t,player)})).filter(({e})=>e);
      // Move around a stopped/slow vehicle; return to the right after passing.
      const pick=candidates.filter(({q,g})=>blocked?g.front>own.front+12||g.frontSpeed>own.frontSpeed+4:q.index>l.index&&g.front>Math.max(45,car.speed*2.8))
        .sort((a,b)=>b.g.front-a.g.front)[0];
      if(pick){to=pick.q;edge=pick.e;}
    }
    if(to)car.intent={to,edge,elapsed:0};
  }
  function updateLaneChange(car,h,player){
    if(car.change){
      // Slow/stopped cars must not slide sideways while waiting.
      if(car.speed>.15)car.change.elapsed+=h;
      if(car.change.elapsed>=car.change.duration){
        const {to,edge}=car.change;car.lane=to;car.change=null;
        car.planned=edge;car.cooldown=4;car.approachAt=null;car.signalCheck=null;
      }
      return;
    }
    const intent=car.intent;if(!intent)return;
    intent.elapsed+=h;
    if(intent.elapsed>5||car.lane.length-car.t<Math.max(25,car.speed*(CHANGE_DURATION+1))||car.lane.crosswalkSignals?.some(c=>c.t>=car.t&&c.t-car.t<Math.max(25,car.speed*(CHANGE_DURATION+1)))){
      car.intent=null;car.cooldown=2;return;
    }
    if(intent.elapsed>=SIGNAL_LEAD&&laneChangeSafe(car,intent.to,player)){
      car.change={to:intent.to,edge:intent.edge,elapsed:0,duration:CHANGE_DURATION};car.intent=null;
    }
  }
  function crossingStop(car,signalTime){
    const crossing=car.lane.crosswalkSignals?.find(c=>c.t>=car.t-1e-6);
    if(!crossing){car.crosswalkCheck=null;return Infinity;}
    const remain=Math.max(0,crossing.t-car.t),state=lightAt(crossing.plan,crossing.group,signalTime);
    if(car.crosswalkCheck!==crossing.id)car.crosswalkCheck=null;
    const checkDistance=Math.max(14,car.speed**2/(2*car.profile.brake)+car.speed*.45+3);
    if(state==='red'||car.speed<.5)car.crosswalkCheck=null;
    if(state==='green'){
      if(remain<=checkDistance&&car.speed>.5)car.crosswalkCheck=crossing.id;
      return Infinity;
    }
    if(state==='yellow'&&car.crosswalkCheck===crossing.id)return Infinity;
    return remain;
  }
  function targetSpeed(car,player,signalTime){
    const lane=car.lane,remain=lane.length-car.t,edge=car.planned,profile=car.profile;
    let desired=lane.limit*profile.factor*Math.min(1,.55+.009*(car.health??100)),stop=Infinity;
    if(lane.kind==='turn'){
      // Sampling is bounded by the short turn; interpolate the speed profile.
      let lo=0,hi=lane.points.length-1;
      while(lo+1<hi){const mid=(lo+hi)>>1;if(lane.points[mid].s<=car.t)lo=mid;else hi=mid;}
      const a=lane.points[lo],b=lane.points[hi];
      desired=Math.min(desired,mix(a.limit,b.limit,clamp((car.t-a.s)/(b.s-a.s||1),0,1)));
    }
    if(lane.kind==='lane'){
      // Anticipate curvature and future speed restrictions, including humps.
      for(const h of lane.humps){const delta=h-car.t;if(delta>=-3&&delta<90)desired=Math.min(desired,Math.sqrt(world(12)**2+2*profile.brake*Math.max(0,delta-4)));}
      const here=lanePose(lane,car.t),ahead=lanePose(lane,Math.min(lane.length,car.t+18)),d=Math.max(1,dist(here,ahead));
      const angle=Math.acos(clamp(here.tx*ahead.tx+here.tz*ahead.tz,-1,1));
      if(angle>.08)desired=Math.min(desired,Math.sqrt(3*d/angle));
    }
    const hasStop=Number.isFinite(lane.stopAt),atStop=hasStop?Math.max(0,lane.stopAt-2.6):null;
    if(hasStop&&(!car.stopSatisfied||!allowed(car,edge,signalTime,player)&&car.t<=atStop+.1))
      stop=Math.max(0,atStop-car.t);
    else if(!allowed(car,edge,signalTime,player,true))stop=Math.max(0,Number.isFinite(lane.yieldAt)&&car.t<=lane.yieldAt-2.5?lane.yieldAt-2.6-car.t:remain-2.6);
    else desired=Math.min(desired,Math.sqrt((edge.to.entryLimit??edge.to.limit)**2+2*profile.brake*Math.max(0,remain-1)));
    stop=Math.min(stop,crossingStop(car,signalTime));
    if(Number.isFinite(stop))desired=Math.min(desired,Math.sqrt(2*profile.brake*stop));
    // Local following and player detection: use forward projection instead of
    // braking for vehicles travelling in the adjacent lane.
    for(const target of [lane,car.change?.to].filter(Boolean)){
      const g=gapInfo(car,target,car.t,player),v=Math.max(0,g.frontSpeed);
      const leaving=car.change&&target===lane;
      // As the vehicle clears its old lane, stop treating that lane's
      // leader as an obstacle. Before that, creep forward with clearance;
      // the oriented collision guard still checks both vehicles.
      if(leaving&&car.change.elapsed/car.change.duration>.65)continue;
      const gap=g.front-(leaving?.35:car.intent&&target===lane&&v<2?4.5:1.25);
      let follow=Math.max(0,(gap-2)/profile.headway+v);
      if(leaving&&gap>.35&&v<2)follow=Math.max(follow,Math.min(1.4,gap*.65));
      desired=Math.min(desired,follow,Math.sqrt(v*v+2*profile.brake*Math.max(0,gap)));
      if(gap<.15||car.intent&&v<2)stop=Math.min(stop,Math.max(0,gap));
    }
    // Cooperate with an indicated merge from the adjacent lane, without
    // stopping traffic or handing priority to a ramp that has not stopped.
    if(lane.kind==='lane')for(const o of cars){
      const merging=o.intent?.to===lane||o.change?.to===lane;
      if(o===car||!merging||o.t<=car.t||o.t-car.t>Math.max(22,car.speed*1.7))continue;
      if(o.speed>2)desired=Math.min(desired,Math.max(o.speed-2,car.speed*.8));
    }
    return {desired,stop};
  }
  function step(h,player,signalTime){
    time+=h;
    // Register approaches together before movement, not in array order.
    for(const car of cars){
      const approaching=!car.crash&&car.planned?.to.kind==='turn'&&car.lane.length-car.t<Math.max(14,car.speed*1.2);
      if(approaching){if(car.approachAt===null)car.approachAt=time;}else car.approachAt=null;
    }
    for(const car of cars){
      if(car.crash){car.stalled=car.speed<.2?car.stalled+h:0;continue;}
      car.prev={x:car.x,z:car.z,yaw:car.yaw};
      const prior={lane:car.lane,t:car.t,planned:car.planned,change:car.change?{...car.change}:null,intent:car.intent?{...car.intent}:null,stopTimer:car.stopTimer,stopSatisfied:car.stopSatisfied,prepared:car.prepared,approachAt:car.approachAt,cooldown:car.cooldown,signalCheck:car.signalCheck,crosswalkCheck:car.crosswalkCheck};
      car.cooldown=Math.max(0,car.cooldown-h);
      car.decision-=h;
      // Do not wait for the random lane-change timer when a junction
      // enters the planning horizon. Complete the manoeuvre before signalling the turn.
      const remain=car.lane.length-car.t;
      const planningRange=Math.max(160,car.lane.limit*8.5);
      const planNow=!car.prepared&&!car.change&&!car.intent&&car.cooldown<=0&&car.t>=8&&
        car.lane.adjacent?.length&&remain<=planningRange&&
        remain>=Math.max(28,car.speed*(CHANGE_DURATION+SIGNAL_LEAD+1));
      if(car.decision<=0||planNow){car.decision=2+random()*3;decide(car,player,signalTime);}
      updateLaneChange(car,h,player);
      const changingTo=car.change?.to??car.intent?.to;
      car.signal=changingTo?Math.sign(changingTo.index-car.lane.index):car.lane.kind==='turn'?(car.lane.roundabout?(car.lane.length-car.t<Math.max(25,car.speed*3)?1:0):car.lane.turn):car.planned&&car.lane.length-car.t<Math.max(45,car.speed*3.5)?car.planned.turn:0;
      checkLight(car,signalTime,player);
      if(Number.isFinite(car.lane.stopAt)&&!car.stopSatisfied){
        const at=car.lane.stopAt-2.6;
        if(car.t>=at-.15&&car.speed<.15){car.stopTimer+=h;if(car.stopTimer>=.9)car.stopSatisfied=true;}
        else car.stopTimer=0;
      }
      const {desired,stop}=targetSpeed(car,player,signalTime),before=car.speed;
      car.speed=clamp(desired,Math.max(0,before-car.profile.brake*h),before+car.profile.accel*h);
      let move=Math.min((before+car.speed)*h/2,stop);
      if(move<=.001&&Number.isFinite(stop))car.speed=0;
      while(move>0){
        const remaining=car.lane.length-car.t;
        if(move<remaining){car.t+=move;break;}
        const edge=car.planned;
        if(!allowed(car,edge,signalTime,player)){car.t=Math.min(car.t,car.lane.length-.01);car.speed=0;break;}
        car.lane=edge.to;car.t=0;move-=remaining;car.change=null;car.intent=null;car.stopTimer=0;car.stopSatisfied=false;
        choose(car);
      }
      const next=pose(car);
      // Final overlap guard for merging vehicles and players who cut in.
      const struck= cars.find(o=>o!==car&&occupied(next,o)&&!occupied(car,o));
      const struckPlayer=player&&occupied(next,player)&&!occupied(car,player);
      if(struckPlayer||struck){
        // Real closing contacts between moving AI cars or with the player
        // get the same impulses as the player's collision path.
        Object.assign(car,next);
        const impact=struckPlayer?collidePair(player,car,true):collidePair(car,struck);
        if(car.crash){if(struckPlayer)pendingImpact=Math.max(pendingImpact,impact);continue;}
        Object.assign(car,prior,pose(car));
      }
      if(cars.some(o=>o!==car&&occupied(next,o))||player&&occupied(next,player)){
        // Roll back the entire path state. Never allow
        // two cars to occupy the same space, even during a lane transition.
        Object.assign(car,prior);
        car.speed=0;
      }
      Object.assign(car,pose(car));
      car.braking=car.speed<before-.1||car.speed<.1;
      car.stalled=car.speed<.2&&!car.planned?car.stalled+h:0;
    }
  }
  function travelWindow(player,radius,visibleDistance){
    const speed=Math.abs(world((player.speed??0)*3.6)),yaw=player.yaw+(player.speed<0?Math.PI:0);
    const fx=Math.sin(yaw),fz=-Math.cos(yaw),visible=Math.max(0,visibleDistance);
    return {speed,fx,fz,visible,outer:Math.min(500,Math.max(radius+30,visible+65+speed*3))};
  }
  function populate(player,radius,window,initial=false){
    if(!player)return;
    const target=Math.min(maxCars,Math.max(3,Math.round(radius/12)));
    let choices=graph.spawnPoints.filter(p=>{
      if(!p.lane.next.length)return false;
      const dx=p.x-player.x,dz=p.z-player.z,d=Math.hypot(dx,dz);
      if(initial)return d>Math.min(30,radius*.45)&&d<radius*.95;
      const ahead=dx*window.fx+dz*window.fz>d*.2;
      const lead=ahead?Math.min(160,window.speed*2):0;
      // Fog/camera safety margin plus a speed-dependent approach corridor.
      return d>window.visible+24+lead&&d<window.outer;
    });
    if(!initial&&window.speed>5){
      const forward=choices.filter(p=>(p.x-player.x)*window.fx+(p.z-player.z)*window.fz>dist(p,player)*.2);
      if(forward.length)choices=forward;
    }
    const attempts=initial?Math.min(8,target):window.speed>12?3:1;
    for(let i=0;i<attempts&&cars.length<target&&choices.length;i++){
      for(let j=0;j<15;j++){
        const p=choices[Math.floor(random()*choices.length)];
        if(!safeGap(null,p,player,12))continue;
        addCar(p.lane,p.t,p.lane.limit*.48);break;
      }
    }
  }
  function prime(player,radius,visibleDistance=radius*.6){
    // Only called behind the opaque loading overlay, never while driving.
    if(!cars.length)populate(player,radius,travelWindow(player,radius,visibleDistance),true);
  }
  function maintain(dt,player,radius,visibleDistance){
    const window=travelWindow(player,radius,visibleDistance);
    for(let i=cars.length-1;i>=0;i--){
      const c=cars[i],dx=c.x-player.x,dz=c.z-player.z,d=Math.hypot(dx,dz),behind=dx*window.fx+dz*window.fz< -d*.25;
      if(d>window.outer+30||behind&&d>window.visible+65||c.stalled>18&&d>window.visible+24)remove(i);
    }
    spawnClock+=dt;
    const interval=window.speed>12?.45:1;
    if(spawnClock+1e-9>=interval){populate(player,radius,window);spawnClock=0;}
  }
  function update(dt,player,radius,signalTime,visibleDistance=radius*.6){
    if(!player)return;
    // Called inside the player's 120 Hz loop, not after the frame.
    // Expensive AI and spawn scans still run only at 10 Hz.
    if(dt===0){maintain(0,player,radius,visibleDistance);return;}
    acc+=Math.min(.5,Math.max(0,dt));
    while(acc+1e-10>=FIXED){
      acc=Math.max(0,acc-FIXED);
      maintain(FIXED,player,radius,visibleDistance);
      step(FIXED,player,signalTime-acc);
    }
  }
  function npcBody(c){
    const v=c.crash;
    return collisionBody(c,v?.vx??Math.sin(c.yaw)*c.speed,v?.vz??-Math.cos(c.yaw)*c.speed,v?.spin??0);
  }
  function playerBody(p){
    const speed=world((p.speed??0)*3.6);
    return collisionBody(p,Math.sin(p.yaw)*speed+(p.impactVx??0),-Math.cos(p.yaw)*speed+(p.impactVz??0),p.impactSpin??0);
  }
  function applyNpc(car,b,closing){
    Object.assign(car,bodyPosition(b));
    car.speed=Math.hypot(b.vx,b.vz);
    const kph=Math.abs(worldKphToGameKph(closing*3.6));
    if(kph>=4)car.health=Math.max(0,(car.health??100)-Math.min(100,.55+.0095*(kph-4)**2));
    car.crash={vx:b.vx,vz:b.vz,spin:clamp(b.omega,-4,4),wait:Math.max(car.crash?.wait??0,1.5),
      severe:car.health<=0};
    car.change=null;car.intent=null;car.approachAt=null;car.signal=0;car.braking=true;
  }
  function applyPlayer(p,b){
    Object.assign(p,bodyPosition(b));
    const forward=b.vx*Math.sin(p.yaw)-b.vz*Math.cos(p.yaw);
    p.speed=p.gear==='P'?0:worldKphToGameKph(forward*3.6)/3.6;
    const motor=world(p.speed*3.6);
    p.impactVx=b.vx-Math.sin(p.yaw)*motor;p.impactVz=b.vz+Math.cos(p.yaw)*motor;
    p.impactSpin=clamp(b.omega,-4,4);
    p.driveAcceleration=0;p.longitudinalAcceleration=0;
  }
  let validPosition=()=>true;
  function collidePair(a,b,isPlayer=false){
    if(dist(a,b)>((a.vehicle?.length??CAR_LENGTH)+(b.vehicle?.length??CAR_LENGTH))/2+2)return 0;
    const ba=isPlayer?playerBody(a):npcBody(a),bb=npcBody(b),beforeA={...ba},beforeB={...bb};
    const contact=resolveVehicleContact(ba,bb);if(!contact)return 0;
    // Don't separate a pair through a building, cliff or water boundary.
    const safeA=validPosition({...a,...bodyPosition(ba)}),safeB=validPosition({...b,...bodyPosition(bb)});
    if(!safeA||!safeB){
      const amount=contact.depth+.012,n=contact.normal;
      if(!safeA){ba.x=beforeA.x;ba.z=beforeA.z;bb.x=beforeB.x+n.x*amount;bb.z=beforeB.z+n.z*amount;}
      if(!safeB){bb.x=beforeB.x;bb.z=beforeB.z;ba.x=beforeA.x-n.x*amount;ba.z=beforeA.z-n.z*amount;}
      if(!validPosition({...a,...bodyPosition(ba)})||!validPosition({...b,...bodyPosition(bb)})){
        ba.x=beforeA.x;ba.z=beforeA.z;bb.x=beforeB.x;bb.z=beforeB.z;
        ba.vx=ba.vz=ba.omega=bb.vx=bb.vz=bb.omega=0;
      }
    }
    if(isPlayer)applyPlayer(a,ba);else applyNpc(a,ba,contact.closing);
    applyNpc(b,bb,contact.closing);
    return Math.abs(worldKphToGameKph(contact.closing*3.6));
  }
  const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  function clearPose(car,p,player,padding=.35){
    return validPosition({...car,...p})&&!cars.some(o=>o!==car&&occupied(p,o,padding))&&(!player||!occupied(p,player,padding));
  }
  // Depois de uma batida leve os carros podem estar dentro da margem
  // extra, sem se sobrepor. Permite sair dela, mas nunca atravessar outro carro.
  function recoveryClear(car,from,p,player){
    return clearPose(car,p,player)||(!clearPose(car,from,player)&&clearPose(car,p,player,0));
  }
  function startRecovery(c,player){
    const candidates=(graph.recoveryPoints??[]).filter(p=>dist(c,p)<22&&p.lane.next.length)
      .map(p=>({p,d:dist(c,p),angle:Math.abs(angleDelta(p.yaw,c.yaw))}))
      .sort((a,b)=>(a.d+3*a.angle+(a.p.lane.road===c.lane.road?0:5))-(b.d+3*b.angle+(b.p.lane.road===c.lane.road?0:5))).slice(0,10);
    for(const {p,d,angle} of candidates){
      if(d<.22&&angle<.13&&clearPose(c,p,player)){
        c.t=p.t;c.lane=p.lane;c.crash=null;c.stalled=0;c.speed=0;Object.assign(c,p);c.prev={...p};choose(c);return true;
      }
      if(d<2.5||angle>1.75)continue;
      // Use a real slow driving curve, forward or reversing when the
      // resting position is behind the target heading. No snap to a lane.
      for(const direction of [1,-1]){
        const fx=Math.sin(c.yaw)*direction,fz=-Math.cos(c.yaw)*direction;
        if((p.x-c.x)*fx+(p.z-c.z)*fz<.5)continue;
        const hand=Math.max(2.5,d*.38),a={x:c.x+fx*hand,z:c.z+fz*hand},b={x:p.x-p.tx*direction*hand,z:p.z-p.tz*direction*hand};
        const points=[{x:c.x,z:c.z,yaw:c.yaw,s:0}],n=Math.max(18,Math.ceil(d/.45));
        let length=0,valid=true;
        for(let i=1;i<=n;i++){
          const u=i/n,v=1-u,x=v*v*v*c.x+3*v*v*u*a.x+3*v*u*u*b.x+u*u*u*p.x,z=v*v*v*c.z+3*v*v*u*a.z+3*v*u*u*b.z+u*u*u*p.z;
          const dx=3*v*v*(a.x-c.x)+6*v*u*(b.x-a.x)+3*u*u*(p.x-b.x),dz=3*v*v*(a.z-c.z)+6*v*u*(b.z-a.z)+3*u*u*(p.z-b.z),yaw=Math.atan2(dx*direction,-dz*direction);
          const step=dist(points.at(-1),{x,z});
          if(Math.abs(angleDelta(yaw,points.at(-1).yaw))>Math.max(.10,step*.55)||!recoveryClear(c,points.at(-1),{x,z,yaw},player)){valid=false;break;}
          length+=step;points.push({x,z,yaw,s:length});
        }
        if(valid){c.crash.recovery={points,length,p,at:0,index:0};return true;}
      }
    }
    return false;
  }
  function advanceCrash(c,h,player){
    const v=c.crash;if(!v)return;
    if(v.recovery){
      const r=v.recovery,speed=Math.min(2.2,c.speed+2*h),at=Math.min(r.length,r.at+speed*h);
      while(r.index+1<r.points.length-1&&r.points[r.index+1].s<at)r.index++;
      const a=r.points[r.index],b=r.points[r.index+1],f=clamp((at-a.s)/(b.s-a.s||1),0,1);
      const p={x:mix(a.x,b.x,f),z:mix(a.z,b.z,f),yaw:a.yaw+angleDelta(b.yaw,a.yaw)*f};
      if(!recoveryClear(c,c,p,player)){
        c.speed=v.vx=v.vz=0;v.recovery=null;v.wait=.75;return;
      }
      v.vx=(p.x-c.x)/h;v.vz=(p.z-c.z)/h;c.speed=speed;Object.assign(c,p);r.at=at;
      if(at>=r.length){
        c.lane=r.p.lane;c.t=r.p.t;c.crash=null;c.stalled=0;c.speed=0;Object.assign(c,r.p);c.prev={...r.p};choose(c);
      }
      return;
    }
    const old={x:c.x,z:c.z,yaw:c.yaw};
    c.x+=v.vx*h;c.z+=v.vz*h;c.yaw+=v.spin*h;
    if((v.vx||v.vz||v.spin)&&!validPosition(c)){Object.assign(c,old);v.vx=v.vz=v.spin=0;}
    const speed=Math.hypot(v.vx,v.vz),fraction=speed?Math.max(0,speed-7.5*h)/speed:0;
    v.vx*=fraction;v.vz*=fraction;v.spin*=Math.exp(-h*2.4);
    if(Math.abs(v.spin)<.02)v.spin=0;
    c.speed=Math.hypot(v.vx,v.vz);v.wait-=h;
    if(!v.severe&&v.wait<=0&&c.speed<.1&&!v.spin){
      if(!startRecovery(c,player))v.wait=1.2+(c.id%7)*.13;
    }
  }
  // Called at the player's existing 120 Hz physics rate. Dynamic bodies
  // exist only after a collision, so normal traffic stays at 10 Hz.
  function physicsStep(player,h,valid=()=>true){
    validPosition=valid;
    let impact=pendingImpact;pendingImpact=0;
    for(const c of cars)if(c.crash)advanceCrash(c,h,player);
    for(const c of cars)if(player)impact=Math.max(impact,collidePair(player,c,true));
    for(let i=0;i<cars.length;i++)if(cars[i].crash&&(cars[i].speed>.03||cars[i].crash.spin))
      for(let j=0;j<cars.length;j++)if(i!==j&&(!cars[j].crash||j>i||cars[j].speed<=.03&&!cars[j].crash.spin))collidePair(cars[i],cars[j]);
    return impact;
  }
  return {cars,addCar,step,update,prime,clear,physicsStep,get blend(){return clamp(acc/FIXED,0,1)},get time(){return time}};
}

