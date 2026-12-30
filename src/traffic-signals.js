import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { terrainHeight } from './world.js?v=0.0.174';
import { lightAt } from './traffic.js?v=0.0.174';

const LAMPS=['red','yellow','green'];
const COLORS={
  red:['#412322','#ff4439'],
  yellow:['#4d4024','#ffdc38'],
  green:['#234033','#48ff78'],
};
export function createTrafficSignals(scene,layout,{heightAt=terrainHeight,initialTime=0}={}){
  const signals=layout.approaches.filter(approach=>approach.signal);
  const group=new THREE.Group();group.name='traffic-signals';
  scene.add(group);
  if(!signals.length)return {update(){}};
  // Três draw calls instanciadas para todos os semáforos.
  const poles=new THREE.InstancedMesh(new THREE.CylinderGeometry(.075,.10,3.1,8),
    new THREE.MeshLambertMaterial({color:'#5d6a63'}),signals.length);
  poles.name='signal-poles';
  const heads=new THREE.InstancedMesh(new THREE.BoxGeometry(.54,1.24,.32),
    new THREE.MeshLambertMaterial({color:'#242b29'}),signals.length);
  heads.name='signal-heads';
  const lenses=new THREE.InstancedMesh(new THREE.CylinderGeometry(.175,.175,.055,16).rotateX(Math.PI/2),
    new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false}),signals.length*3);
  lenses.name='signal-lenses';
  const helper=new THREE.Object3D();
  const color=new THREE.Color();
  const plans=new Map(layout.junctionPlans.map(plan=>[plan.id,plan]));
  const previous=Array(signals.length).fill(null);
  function setMatrix(mesh,index,x,y,z,yaw){
    helper.position.set(x,y,z);helper.rotation.set(0,yaw,0);
    helper.updateMatrix();mesh.setMatrixAt(index,helper.matrix);
  }
  for(let i=0;i<signals.length;i++){
    const {x,z,ox,oz}=signals[i].signal;
    const ground=heightAt(x,z),yaw=Math.atan2(ox,oz);
    setMatrix(poles,i,x,ground+1.55,z,yaw);
    setMatrix(heads,i,x,ground+3.35,z,yaw);
    for(let j=0;j<3;j++){
      setMatrix(lenses,i*3+j,x+ox*.18,ground+3.74-j*.39,z+oz*.18,yaw);
    }
  }
  for(const mesh of [poles,heads,lenses]){
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  let time=initialTime;
  function update(elapsed){
    if(Number.isFinite(elapsed)&&elapsed>0)time+=elapsed;
    let changed=false;
    for(let i=0;i<signals.length;i++){
      const {nodeId,roadId}=signals[i],plan=plans.get(nodeId);
      const state=plan?lightAt(plan,roadId,time):'red';
      if(previous[i]===state)continue;
      previous[i]=state;
      for(let j=0;j<LAMPS.length;j++){
        const lamp=LAMPS[j];
        color.set(COLORS[lamp][Number(state===lamp)]);
        lenses.setColorAt(i*3+j,color);
      }
      changed=true;
    }
    if(changed)lenses.instanceColor.needsUpdate=true;
  }
  update(0);
  return {group,update};
}



