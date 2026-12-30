// All AI cars share a handful of instanced meshes (no vehicle-by-vehicle
// geometries, materials, shadows, lights or downloads).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import {buildTrafficGraph,createTrafficSimulation} from './npc-traffic.js?v=0.0.176';
import {officialDrivingHeight} from './official-roads.js?v=0.0.176';
const PAINT=[0x748b9d,0xf0eee7,0x9f342f,0x59645d,0x2f516c,0xbaa16d,0x373c43,0x86a6a7];
export function createNpcTraffic(scene,network,{mobile=false}={}){
  const limit=mobile?12:26,sim=createTrafficSimulation(buildTrafficGraph(network),{maxCars:limit});
  const group=new THREE.Group();group.name='npc-traffic';scene.add(group);
  const helper=new THREE.Object3D(),color=new THREE.Color();
  const meshes=[];
  function mesh(name,geometry,material,count){
    const m=new THREE.InstancedMesh(geometry,material,limit*count);
    m.name=name;m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(m);meshes.push(m);return m;
  }
  const box=new THREE.BoxGeometry(1,1,1),rubber=new THREE.CylinderGeometry(.36,.36,.22,10).rotateZ(Math.PI/2);
  const solid=new THREE.MeshLambertMaterial({color:0xffffff}),glass=new THREE.MeshLambertMaterial({color:0x334e5d}),tire=new THREE.MeshLambertMaterial({color:0x25282c});
  const glowing=new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false});
  const body=mesh('traffic-body',box,solid,1),roof=mesh('traffic-roof',box,solid,1),windows=mesh('traffic-windows',box,glass,1),
    wheels=mesh('traffic-wheels',rubber,tire,4),lamps=mesh('traffic-lamps',box,glowing,4),signals=mesh('traffic-indicators',box,glowing,4);
  function part(m,i,x,y,z,yaw,ox,oy,oz,w,h,d,paint){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    // Vehicle forward = -Z; same convention as player.
    helper.position.set(x+c*ox-s*oz,y+oy,z+s*ox+c*oz);helper.rotation.set(0,-yaw,0);
    helper.scale.set(w,h,d);helper.updateMatrix();m.setMatrixAt(i,helper.matrix);
    if(paint!==undefined)m.setColorAt(i,color.set(paint));
  }
  const radiusFor=distance=>Math.max(55,Math.min(240,(distance-.4)*32));
  function update(dt,player,renderDistance,signalTime,enabled,night,visibleDistance,loading=false){
    if(!enabled){if(sim.cars.length)sim.clear();for(const m of meshes)m.count=0;return;}
    const radius=radiusFor(renderDistance);
    if(loading)sim.prime(player,radius,visibleDistance);
    // AI was already advanced alongside the player physics.
    const blink=Math.floor(sim.time*2.8)%2===0,alpha=sim.blend;
    let i=0;
    for(const car of sim.cars){
      const p=car.crash?car:car.prev??car,x=p.x+(car.x-p.x)*alpha,z=p.z+(car.z-p.z)*alpha;
      const yaw=p.yaw+Math.atan2(Math.sin(car.yaw-p.yaw),Math.cos(car.yaw-p.yaw))*alpha;
      if(Math.hypot(x-player.x,z-player.z)>visibleDistance+24)continue;
      // No terrain/mesh lookup for distant cars; keep height cached between ticks.
      if(car.heightX!==car.x||car.heightZ!==car.z){car.heightX=car.x;car.heightZ=car.z;car.height=officialDrivingHeight(car.x,car.z,network);}
      if(!Number.isFinite(car.height))continue;
      const y=car.height,paint=PAINT[car.color];
      part(body,i,x,y,z,yaw,0,.68,0,1.76,.57,3.78,paint);
      part(windows,i,x,y,z,yaw,0,1.11,.12,1.48,.43,1.9);
      part(roof,i,x,y,z,yaw,0,1.36,.17,1.4,.12,1.7,paint);
      let j=0;
      for(const side of [-1,1])for(const end of [-1,1]){
        part(wheels,i*4+j,x,y,z,yaw,side*.82,.36,end*1.16,1,1,1);
        const lamp=end<0?(night>.28?0xfff4cc:0x9b9e96):car.braking?0xff3029:0x85332f;
        part(lamps,i*4+j,x,y,z,yaw,side*.58,.72,end*1.9,.32,.16,.045,lamp);
        const indicator=blink&&(car.crash||car.signal===side)?0xffb52c:0x604321;
        part(signals,i*4+j,x,y,z,yaw,side*.76,.72,end*1.92,.17,.14,.05,indicator);
        j++;
      }
      i++;
    }
    for(const m of [body,windows,roof])m.count=i;
    for(const m of [wheels,lamps,signals])m.count=i*4;
    for(const m of meshes){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
  }
  return {update,advance(dt,player,renderDistance,signalTime,visibleDistance){
    sim.update(dt,player,radiusFor(renderDistance),signalTime,visibleDistance);
  },clear:()=>{sim.clear();for(const m of meshes)m.count=0;},physicsStep:sim.physicsStep,sim};
}

