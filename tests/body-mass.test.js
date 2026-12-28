import test from 'node:test';
import assert from 'node:assert/strict';
import {bodyMotion,bodyPivotOffset,BODY_TRAVEL_LIMIT} from '../src/comfort.js';
import {createVehicleState,stepVehicle,FIXED_STEP} from '../src/driving.js';
import {createFixedClock} from '../src/frame-timing.js';
import {VEHICLE_CATALOG} from '../src/vehicle-catalog.js';

function neutral(){return {speed:0,yawRate:0,longitudinalAcceleration:0};}
function createRig(player=neutral(),grade=0){
  const rig={};
  bodyMotion(rig,player,0,{grade});
  return rig;
}
function advance(rig,player,seconds,grade=0,enabled=true){
  let pose;
  for(let i=0;i<Math.round(seconds/FIXED_STEP);i++)pose=bodyMotion(rig,player,FIXED_STEP,{grade},enabled);
  return pose;
}

test('carroceria tem atraso natural e mergulha durante a frenagem, não por pressionar uma tecla',()=>{
  const rig=createRig(),accelerating={speed:6,yawRate:0,longitudinalAcceleration:3};
  const first=advance(rig,accelerating,FIXED_STEP);
  const loaded=advance(rig,accelerating,.7);
  assert.ok(first.pitch>0&&first.pitch<loaded.pitch*.1);
  assert.ok(loaded.pitch>.025);
  const braking={speed:8,yawRate:0,longitudinalAcceleration:-9};
  const dive=advance(rig,braking,.5);
  assert.ok(dive.pitch<-.04);
  const settled=advance(rig,neutral(),2);
  assert.ok(Math.abs(settled.pitch)<.0001);
});

test('transferência de peso acompanha o sentido real da aceleração lateral e longitudinal',()=>{
  for(const speed of [10,-10]){
    const rig=createRig(),turn={speed,yawRate:.5*Math.sign(speed),longitudinalAcceleration:3*Math.sign(speed)};
    const pose=advance(rig,turn,1);
    assert.ok(pose.roll>0);
    assert.equal(Math.sign(pose.pitch),Math.sign(speed));
    const opposite=advance(rig,{...turn,yawRate:-turn.yawRate},1);
    assert.ok(opposite.roll<0);
  }
});

test('curso aproximado limitado para todas as carrocerias, inclusive em carga combinada',()=>{
  for(const vehicle of VEHICLE_CATALOG){
    const rig=createRig();
    for(const source of [
      {speed:30,yawRate:1,longitudinalAcceleration:-20,vehicle},
      {speed:30,yawRate:-1,longitudinalAcceleration:10,vehicle},
    ]){
      for(let i=0;i<240;i++){
        const pose=bodyMotion(rig,source,FIXED_STEP,{grade:i<30?.4:-.4});
        const travel=Math.abs(pose.roll)*vehicle.trackWidth/2+Math.abs(pose.pitch)*vehicle.wheelbase/2+Math.abs(pose.heave);
        assert.ok(travel<=BODY_TRAVEL_LIMIT+1e-12,vehicle.id);
      }
    }
  }
});

test('desnível gera compressão suave e ladeira constante não mantém a carroceria deslocada',()=>{
  const player={speed:8,yawRate:0,longitudinalAcceleration:0};
  const rig=createRig(player);
  let low=0,high=0;
  for(let i=0;i<100;i++){
    const grade=.18*Math.sin(2*Math.PI*i/99);
    const pose=bodyMotion(rig,player,FIXED_STEP,{grade});
    low=Math.min(low,pose.heave);high=Math.max(high,pose.heave);
    assert.ok(Math.abs(pose.heave)<=.035+1e-9);
  }
  assert.ok(low<-.003&&high>.003);
  const slope=advance(rig,player,2,.1);
  assert.ok(Math.abs(slope.heave)<.0001);
  const reset=bodyMotion(rig,neutral(),0,{grade:0});
  assert.deepEqual(reset,{roll:0,pitch:0,heave:0});
});

test('opção de balanço desativada preserva resposta discreta sem compressão de lombadas',()=>{
  const player={speed:12,yawRate:.5,longitudinalAcceleration:3};
  const rich=advance(createRig(),player,1,.2,true);
  const basic=advance(createRig(),player,1,.2,false);
  assert.ok(rich.roll>basic.roll&&rich.pitch>basic.pitch);
  assert.equal(basic.heave,0);
});

test('compensação do pivô mantém o eixo de referência fixo e desloca só a massa suspensa',()=>{
  for(const roll of [-.08,0,.08])for(const pitch of [-.07,0,.07]){
    const pivot=.34,motion={roll,pitch,heave:-.02},offset=bodyPivotOffset(motion,pivot);
    // R_x(pitch) * R_z(roll) aplicado ao ponto (0, pivot, 0).
    const rotated={x:-pivot*Math.sin(roll),y:pivot*Math.cos(roll)*Math.cos(pitch),z:pivot*Math.cos(roll)*Math.sin(pitch)};
    assert.ok(Math.abs(rotated.x+offset.x)<1e-12);
    assert.ok(Math.abs(rotated.z+offset.z)<1e-12);
    assert.ok(Math.abs(rotated.y+offset.y-(pivot+motion.heave))<1e-12);
  }
});

test('movimento de massa suspensa acompanha os passos fixos de 5 a 144 FPS sem alterar a física',()=>{
  const results=[5,30,60,144].map(fps=>{
    const player=createVehicleState({gear:'D'}),reference=createVehicleState({gear:'D'}),rig=createRig();
    const clock=createFixedClock(FIXED_STEP);
    let pose;
    for(const input of [{throttle:1},{steer:.5,throttle:.4},{brake:1},{}]){
      for(let i=0;i<fps;i++)clock.advance(1/fps,dt=>{
        stepVehicle(player,input,dt,0,true);
        stepVehicle(reference,input,dt,0,true);
        pose=bodyMotion(rig,player,dt,{grade:0});
      });
    }
    assert.deepEqual(player,reference);
    assert.ok(player.distance>1);
    return {pose,player};
  });
  for(const result of results)assert.deepEqual(result,results[0]);
});
