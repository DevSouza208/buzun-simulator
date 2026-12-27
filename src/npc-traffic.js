// Pure traffic network and bounded simulator. Distances are world metres;
// limits are authored in dashboard km/h, converted with the same driving curve.
import {pointAtRoad} from './official-roads.js?v=0.0.127';
import {chunkAt,chunkKey} from './chunks.js?v=0.0.127';
import {pointInConvex,intersectConvex} from './road-surface.js?v=0.0.127';
import {rectangle} from './city-layout.js?v=0.0.127';
import {lightAt} from './traffic.js?v=0.0.127';
import {gameKphToWorldKph} from './driving.js?v=0.0.127';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const world=kph=>gameKphToWorldKph(kph)/3.6;
const CAR_LENGTH=3.8,CAR_WIDTH=1.78,FIXED=.1;
export const TRAFFIC_LIMITS=Object.freeze({collector:50,avenue:60,diagonal:60,arterial:50,slip:25,local:30,neighborhood:20});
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
function connector(network,a,b,node,turn){
  const from=lanePose(a,a.length),to=lanePose(b,0),span=dist(from,to);
  // Try several tangent lengths; accept only a path entirely on asphalt.
  for(const ratio of [.46,.32,.60,.82,.18]){
    const h=Math.max(3,span*ratio),c={x:from.x+from.tx*h,z:from.z+from.tz*h},d={x:to.x-to.tx*h,z:to.z-to.tz*h};
    const points=[],n=Math.max(12,Math.ceil(span/1.3));let length=0,valid=true,curvature=0;
    for(let i=0;i<=n;i++){
      const t=i/n,u=1-t,x=u*u*u*from.x+3*u*u*t*c.x+3*u*t*t*d.x+t*t*t*to.x,z=u*u*u*from.z+3*u*u*t*c.z+3*u*t*t*d.z+t*t*t*to.z;
      const dx=3*u*u*(c.x-from.x)+6*u*t*(d.x-c.x)+3*t*t*(to.x-d.x),dz=3*u*u*(c.z-from.z)+6*u*t*(d.z-c.z)+3*t*t*(to.z-d.z),l=Math.hypot(dx,dz)||1,tx=dx/l,tz=dz/l;
      if(![-.76,0,.76].every(k=>asphaltAt(network,x-tz*k,z+tx*k))){valid=false;break;}
      if(i){const prev=points.at(-1),step=dist(prev,{x,z});length+=step;
        curvature=Math.max(curvature,Math.acos(clamp(prev.tx*tx+prev.tz*tz,-1,1))/Math.max(.1,step));}
      points.push({x,z,tx,tz,s:length});
    }
    if(valid&&length>1)return {id:'turn:'+a.id+'>'+b.id,kind:'turn',node:node.id,points,length,turn,
      limit:Math.min(a.limit,b.limit,world(turn?25:40),Math.sqrt(3/Math.max(.003,curvature))),next:[{to:b,turn:0}]};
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
  function add(map,key,item){if(!map.has(key))map.set(key,[]);map.get(key).push(item);}
  for(const r of network.roads){
    const low=clamp(r.markStart,0,r.length),high=clamp(r.markEnd,low,r.length);
    if(high-low<3)continue;
    for(const dir of r.oneWay?[1]:[1,-1]){
      // A ramp may join just inside the outbound crosswalk marking. Let
      // the outbound lane begin at that merge, without moving the incoming stop line.
      const joins=network.roads.filter(q=>q.oneWay&&q.to?.roadId===r.id&&q.to.dir===dir).map(q=>q.to.s);
      const start=dir===1?Math.min(low,...joins):Math.max(high,...joins),end=dir===1?high:low;
      const positions=[...new Set(splits.get(r.id)??[])].filter(s=>s>Math.min(start,end)+1&&s<Math.max(start,end)-1).sort((a,b)=>dir*(a-b));
      const stations=[start,...positions,end];
      for(let index=0;index<r.lanes;index++){
        let previous;
        const width=r.oneWay?r.width:r.laneWidth??r.width/(2*r.lanes);
        const offset=r.oneWay?0:dir*(r.width/2-(r.lanes-index-.5)*width);
        for(let j=1;j<stations.length;j++){
          const startS=stations[j-1],endS=stations[j],length=Math.abs(endS-startS);
          const lane={id:r.id+':'+dir+':'+index+':'+j,kind:'lane',road:r,dir,index,startS,endS,length,offset,
            limit:world(TRAFFIC_LIMITS[r.kind]??30),next:[],humps:[]};
          for(const h of network.humps??[])if(h.roadId===r.id&&h.s>=Math.min(startS,endS)&&h.s<=Math.max(startS,endS))lane.humps.push((h.s-startS)*dir);
          if(Number.isFinite(r.stopS)&&r.stopS>=Math.min(startS,endS)&&r.stopS<=Math.max(startS,endS))lane.stopAt=(r.stopS-startS)*dir;
          lanes.push(lane);add(byRoad,r.id,lane);
          if(previous)previous.next.push({to:lane,turn:0});
          else if(!r.oneWay)add(outgoing,dir===1?r.a:r.b,lane);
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
      const approach=network.approaches.find(p=>p.nodeId===node.id&&p.road.id===a.road.id);
      a.signal=approach?.groupId?{plan:plans.get(node.id),group:approach.groupId}:null;
      for(const b of outs){
        if(a.road===b.road)continue; // no invented U-turns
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
    if(!slip||!f||!t)continue;
    const from=(byRoad.get(f.roadId)??[]).find(l=>l.dir===f.dir&&l.index===l.road.lanes-1&&Math.abs(l.endS-f.s)<.01);
    const to=(byRoad.get(t.roadId)??[]).find(l=>l.dir===t.dir&&l.index===l.road.lanes-1&&Math.abs(l.startS-t.s)<.01);
    if(from&&to){from.next.push({to:slip,turn:1,merge:true});slip.next.push({to,turn:0,merge:true});}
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
  return {lanes,turns,spawnPoints,byRoad,network};
}
const occupied=(a,b,padding=0)=>{
  if(dist(a,b)>5+padding)return false;
  const av=a.vehicle,bv=b.vehicle;
  return intersectConvex(rectangle(a.x,a.z,-a.yaw,av?.width??CAR_WIDTH,(av?.length??CAR_LENGTH)+padding),
    rectangle(b.x,b.z,-b.yaw,bv?.width??CAR_WIDTH,(bv?.length??CAR_LENGTH)+padding)).length>0;
};
export function createTrafficSimulation(graph,{maxCars=24,random=Math.random}={}){
  const cars=[];let serial=0,time=0,acc=0,spawnClock=1;
  function choose(car){
    const all=car.lane.next,live=all.filter(e=>e.to.kind==='turn'?e.to.next[0]?.to.next.length:e.to.next.length),list=live.length?live:all;
    car.planned=list.length?list[Math.floor(random()*list.length)]:null;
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
    const car={id:++serial,lane,t,speed,profile:DRIVER_PROFILES[Math.floor(random()*DRIVER_PROFILES.length)],color:Math.floor(random()*8),decision:3+random()*7,signal:0,braking:false,planned:null,change:null,stalled:0,stopTimer:0,stopSatisfied:false};
    Object.assign(car,pose(car));car.prev={x:car.x,z:car.z,yaw:car.yaw};choose(car);cars.push(car);return car;
  }
  function remove(i){cars.splice(i,1);}
  function clear(){cars.length=0;acc=0;spawnClock=1;}
  function safeGap(car,p,player,range=9){
    return !cars.some(o=>o!==car&&dist(o,p)<range)&&(!player||dist(player,p)>range);
  }
  function entryFree(car,lane,player,range=8){
    const p=lanePose(lane,0);
    return ![...cars,player].filter(Boolean).some(o=>{
      if(o===car)return false;
      const dx=o.x-p.x,dz=o.z-p.z,along=dx*p.tx+dz*p.tz,side=Math.abs(dx*p.tz-dz*p.tx);
      return side<2.05&&along>-4&&along<range;
    });
  }
  function signalState(car,signalTime){
    const light=car.lane.signal;return light?.plan?lightAt(light.plan,light.group,signalTime):'green';
  }
  function allowed(car,edge,signalTime,player){
    if(!edge)return false;
    const path=edge.to;
    if(path.kind==='turn'){
      const state=signalState(car,signalTime),stopDist=car.speed**2/(2*car.profile.brake);
      if(state==='red'||state==='yellow'&&stopDist<car.lane.length-car.t-2)return false;
      if(cars.some(o=>o!==car&&o.lane.kind==='turn'&&o.lane.node===path.node&&
        (o.lane===path?o.t<Math.max(11,car.speed*.8):path.conflicts.has(o.lane.id))))return false;
      // Don't enter a blocked intersection: leave room on its exit lane.
      const exit=path.next[0]?.to;
      if(exit&&!entryFree(car,exit,player,9))return false;
    }else if(edge.merge&&!entryFree(car,path,player,8))return false;
    return true;
  }
  function changeLane(car,player){
    const l=car.lane;
    if(l.kind!=='lane'||l.road.oneWay||car.change||car.speed<3||car.t<11||l.length-car.t<50)return;
    const choices=(graph.byRoad.get(l.road.id)??[]).filter(q=>q.dir===l.dir&&q.startS===l.startS&&q.endS===l.endS&&Math.abs(q.index-l.index)===1&&q.next.length);
    const to=choices[Math.floor(random()*choices.length)];
    if(!to)return;
    const p=lanePose(to,car.t),gap=Math.max(8,car.speed*.65);
    if(!safeGap(car,p,player,gap)||!safeGap(car,lanePose(to,car.t+gap),player,7))return;
    car.change={to,elapsed:0,duration:2.2};car.signal=Math.sign(to.index-l.index);
  }
  function targetSpeed(car,player,signalTime){
    const lane=car.lane,remain=lane.length-car.t,edge=car.planned,profile=car.profile;
    let desired=lane.limit*profile.factor,stop=Infinity;
    if(lane.kind==='lane'){
      // Anticipate curvature and future speed restrictions, including humps.
      for(const h of lane.humps){const delta=h-car.t;if(delta>-2&&delta<90)desired=Math.min(desired,Math.sqrt(world(12)**2+2*profile.brake*Math.max(0,delta-3)));}
      const here=lanePose(lane,car.t),ahead=lanePose(lane,Math.min(lane.length,car.t+18)),d=Math.max(1,dist(here,ahead));
      const angle=Math.acos(clamp(here.tx*ahead.tx+here.tz*ahead.tz,-1,1));
      if(angle>.08)desired=Math.min(desired,Math.sqrt(3*d/angle));
    }
    const hasStop=Number.isFinite(lane.stopAt),atStop=hasStop?Math.max(0,lane.stopAt-2.6):null;
    if(hasStop&&(!car.stopSatisfied||!allowed(car,edge,signalTime,player)&&car.t<=atStop+.1))
      stop=Math.max(0,atStop-car.t);
    else if(!allowed(car,edge,signalTime,player))stop=Math.max(0,remain-2.6);
    else desired=Math.min(desired,Math.sqrt(edge.to.limit**2+2*profile.brake*Math.max(0,remain-1)));
    if(Number.isFinite(stop))desired=Math.min(desired,Math.sqrt(2*profile.brake*stop));
    // Local following and player detection: use forward projection instead of
    // braking for vehicles travelling in the adjacent lane.
    const p=pose(car);
    for(const o of [...cars,player].filter(Boolean)){
      if(o===car)continue;
      const dx=o.x-p.x,dz=o.z-p.z,along=dx*p.tx+dz*p.tz,side=Math.abs(dx*p.tz-dz*p.tx);
      if(along<=0||along>100||side>1.9)continue;
      const gap=along-(CAR_LENGTH+(o.vehicle?.length??CAR_LENGTH))/2-1.25;
      const alignment=Math.cos((o.yaw??p.yaw)-p.yaw),v=o===player?Math.max(0,world((o.speed??0)*3.6)*alignment):Math.max(0,o.speed*alignment);
      desired=Math.min(desired,Math.max(0,(gap-2)/profile.headway+v),Math.sqrt(v*v+2*profile.brake*Math.max(0,gap)));
      if(gap<.5)stop=Math.min(stop,Math.max(0,gap));
    }
    return {desired,stop};
  }
  function step(h,player,signalTime){
    time+=h;
    for(const car of cars){
      car.prev={x:car.x,z:car.z,yaw:car.yaw};
      const prior={lane:car.lane,t:car.t,planned:car.planned,change:car.change?{...car.change}:null,stopTimer:car.stopTimer,stopSatisfied:car.stopSatisfied};
      car.decision-=h;
      if(car.decision<=0){car.decision=4+random()*8;if(random()<.6)changeLane(car,player);}
      if(car.change){
        car.change.elapsed+=h;
        if(car.change.elapsed>=car.change.duration){car.lane=car.change.to;car.change=null;choose(car);}
      }
      if(!car.change)car.signal=car.lane.kind==='turn'?car.lane.turn:car.planned&&car.lane.length-car.t<Math.max(30,car.speed*2.4)?car.planned.turn:0;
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
        car.lane=edge.to;car.t=0;move-=remaining;car.change=null;car.stopTimer=0;car.stopSatisfied=false;
        choose(car);
      }
      const next=pose(car);
      // Final overlap guard for merging vehicles and players who cut in.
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
  function update(dt,player,radius,signalTime,visibleDistance=radius*.6){
    if(!player)return;
    const window=travelWindow(player,radius,visibleDistance);
    for(let i=cars.length-1;i>=0;i--){
      const c=cars[i],dx=c.x-player.x,dz=c.z-player.z,d=Math.hypot(dx,dz),behind=dx*window.fx+dz*window.fz< -d*.25;
      if(d>window.outer+30||behind&&d>window.visible+65||c.stalled>18&&d>window.visible+24)remove(i);
    }
    spawnClock+=dt;
    const interval=window.speed>12?.45:1;
    if(spawnClock>=interval){populate(player,radius,window);spawnClock=0;}
    acc+=Math.min(.5,Math.max(0,dt));
    while(acc>=FIXED){acc-=FIXED;step(FIXED,player,signalTime-acc);}
  }
  function stopPlayer(state,previous){
    if(!cars.some(c=>occupied(state,c)&&(!occupied({...state,...previous},c)||dist(state,c)<=dist(previous,c))))return false;
    Object.assign(state,{x:previous.x,z:previous.z,yaw:previous.yaw,distance:previous.distance,speed:0,yawRate:0,driveAcceleration:0,longitudinalAcceleration:0});
    return true;
  }
  return {cars,addCar,step,update,prime,clear,stopPlayer,get blend(){return clamp(acc/FIXED,0,1)},get time(){return time}};
}
