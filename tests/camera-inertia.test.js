import test from 'node:test';
import assert from 'node:assert/strict';
import {chaseMotion,chaseVertical,calmFraming} from '../src/comfort.js';
import {chaseFraming,createFixedClock} from '../src/frame-timing.js';
import {createVehicleState,stepVehicle,FIXED_STEP} from '../src/driving.js';

const frame=chaseFraming(16/9,0,40);
const step=1/120;
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
test('braço reage de forma limitada à aceleração, frenagem, curva e retorno',()=>{
  for(const calm of [true,false]){
    const rig={},car={speed:10,yaw:0,yawRate:0,gear:'D'};
    chaseMotion(rig,car,frame,0,calm,true);
    for(let i=0;i<60;i++){
      car.speed+=4*step;
      car.yawRate=.4;car.yaw+=car.yawRate*step;
      chaseMotion(rig,car,frame,step,calm);
    }
    const accelerating={...rig.pose};
    assert.ok(accelerating.surge>car.speed*.025);
    assert.ok(accelerating.sway<0&&accelerating.lift>0);
    assert.ok(Math.abs(delta(accelerating.heading,car.yaw))<=.24+1e-9);
    for(let i=0;i<60;i++){
      car.speed-=8*step;car.yawRate=-.4;car.yaw+=car.yawRate*step;
      chaseMotion(rig,car,frame,step,calm);
    }
    const braking={...rig.pose};
    assert.ok(braking.surge<car.speed*.025);
    assert.ok(braking.sway>0&&braking.lift<0);
    car.speed=0;car.yawRate=0;
    for(let i=0;i<240;i++)chaseMotion(rig,car,frame,step,calm);
    for(const key of ['surge','sway','lift'])assert.ok(Math.abs(rig.pose[key])<1e-5);
    assert.ok(Math.abs(delta(rig.pose.heading,car.yaw))<1e-5);
  }
});
test('limites em alta velocidade, mudança brusca de rumo e colisão',()=>{
  const rig={},car={speed:35,yaw:Math.PI-.02,gear:'D',yawRate:0};
  chaseMotion(rig,car,frame,0,true,true);
  car.yaw=-Math.PI+.02;
  chaseMotion(rig,car,frame,step,true);
  assert.ok(Math.abs(delta(rig.pose.heading,car.yaw))<.05);
  for(let i=0;i<180;i++){
    car.yaw+=.2;car.yawRate=5;car.speed=i%2?80:0;
    const pose=chaseMotion(rig,car,frame,step,true);
    assert.ok(Math.abs(delta(pose.heading,car.yaw))<=.24+1e-8);
    assert.ok(pose.surge>=-.48&&pose.surge<=1.05);
    assert.ok(Math.abs(pose.sway)<=.36);
    assert.ok(pose.lift>=-.12&&pose.lift<=.10);
  }
  car.speed=0;car.yaw=2;car.gear='R';
  const reverse=chaseMotion(rig,car,frame,step,true);
  assert.equal(reverse.heading,2);
  assert.equal(Math.abs(reverse.sway),0);assert.equal(reverse.surge,0);
  car.yaw=-1;car.gear='D';
  const teleport=chaseMotion(rig,car,frame,0,true,true);
  assert.equal(teleport.heading,-1);assert.equal(Math.abs(teleport.aimCorrection),0);
});
test('mudança de FOV e distância sem salto, preservando o enquadramento de cada modo',()=>{
  for(const aspect of [.5,1.8]){
    const rig={},car={speed:0,yaw:0,gear:'D'};
    const low=chaseFraming(aspect,0,40),high=chaseFraming(aspect,40,40);
    chaseMotion(rig,car,low,0,false,true);
    car.speed=40;
    let last=low.fov;
    for(let i=0;i<240;i++){
      const motion=chaseMotion(rig,car,high,step,false);
      assert.ok(motion.fov>=last&&motion.fov<=high.fov);
      assert.ok(motion.distance>=low.distance&&motion.distance<=high.distance);
      last=motion.fov;
    }
    assert.ok(high.fov-last<.0001);
    const calm=calmFraming(aspect);
    assert.equal(chaseMotion(rig,car,calm,0,true).fov,last);
    for(let i=0;i<360;i++)chaseMotion(rig,car,calm,step,true);
    assert.ok(Math.abs(rig.pose.fov-calm.fov)<.0001);
  }
});
test('elevação evita terreno e recupera a altura sem queda instantânea',()=>{
  const rig={};
  assert.deepEqual(chaseVertical(rig,4,1,0,0,true),{height:4,aim:1});
  const climb=chaseVertical(rig,9,5,7,step);
  assert.equal(climb.height,8.1);
  assert.ok(climb.aim>1&&climb.aim<5);
  const descent=chaseVertical(rig,4,1,0,step);
  assert.ok(descent.height>7.9&&descent.height<8.1);
  for(let i=0;i<180;i++)chaseVertical(rig,4,1,0,step);
  assert.ok(Math.abs(rig.cameraY.x-4)<.0001);
  assert.deepEqual(chaseVertical(rig,100,97,95,0,true),{height:100,aim:97});
});
test('inércia horizontal e FOV seguem a mesma física em 5, 30, 60 e 144 FPS',()=>{
  function simulate(fps){
    const clock=createFixedClock(FIXED_STEP),rig={},car=createVehicleState({gear:'D',speed:12});
    chaseMotion(rig,car,frame,0,false,true);
    const samples=[];
    for(let i=0;i<fps*3;i++){
      clock.advance(1/fps,dt=>{
        const input=samples.length<120?{throttle:1,steer:.5}:samples.length<240?{brake:.5,steer:-.5}:{throttle:.2};
        stepVehicle(car,input,dt,0,true);
        const pose=chaseMotion(rig,car,chaseFraming(1.8,car.speed,40),dt,false);
        samples.push({...pose});
      });
      // Repetir leitura renderizada não deve consumir tempo nem excitar a mola.
      const before={...rig.pose};
      assert.deepEqual(chaseMotion(rig,car,frame,0,false),before);
    }
    return samples;
  }
  const expected=simulate(60);
  for(const fps of [5,30,144])assert.deepEqual(simulate(fps),expected);
});
