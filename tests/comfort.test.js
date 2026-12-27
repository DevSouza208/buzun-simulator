import test from 'node:test';
import assert from 'node:assert/strict';
import {createVehicleState,stepVehicle,FIXED_STEP,selectGear,steeringLimit} from '../src/driving.js';
import {spring,followHeading,calmFraming,bodyMotion} from '../src/comfort.js';
import {chaseFraming} from '../src/frame-timing.js';

function advance(car,input,n,smooth=true){
  for(let i=0;i<n;i++) stepVehicle(car,input,FIXED_STEP,0,smooth);
  return car;
}

test('mola assenta sem ultrapassar o alvo, de 5 a 120 Hz',()=>{
  const results=[5,30,60,120].map(hz=>{
    const axis={x:0,v:0};
    for(let i=0;i<hz;i++)assert.ok(spring(axis,1,9,1/hz)<=1);
    return axis.x;
  });
  assert.ok(results[0]>.998 && Math.max(...results)-Math.min(...results)<1e-10);
});

test('câmera cruza 180 graus pelo arco curto e reinicia em ré ou teleporte',()=>{
  const axis={};
  followHeading(axis,Math.PI-.02,0,true);
  const angle=followHeading(axis,-Math.PI+.02,.016,false);
  assert.ok(Math.abs(angle+Math.PI)<.021);
  assert.equal(followHeading(axis,1,0,true),1);
  assert.equal(axis.v,0);
});

test('enquadramento alto, distante e fechado em retrato e paisagem',()=>{
  for(const ratio of [.48,1,1.8,2.2]){
    const old=chaseFraming(ratio,26), next=calmFraming(ratio);
    assert.ok(next.height>old.height && next.distance>old.distance && next.fov<old.fov);
  }
});

test('esterço progressivo respeita a fração analógica e volta suavemente',()=>{
  const car=createVehicleState({gear:'D'});
  const angle=()=>advance(car,{steer:.5,brake:1},1).steerAngle;
  const first=angle();
  assert.ok(first>0 && angle()>2*first);
  advance(car,{steer:.5,brake:1},120);
  assert.ok(Math.abs(car.steerAngle/steeringLimit(0)-.5)<.001);
  assert.ok(advance(car,{brake:1},12).steerAngle>.12);
  assert.ok(advance(car,{brake:1},100).steerAngle<.001);
});

test('arranque gradual em D e R, freio preservado e pedal zerado em N',()=>{
  for(const gear of ['D','R']){
    const start=()=>createVehicleState({gear});
    const car=advance(start(),{throttle:1},60);
    assert.ok(Math.abs(car.speed)<Math.abs(advance(start(),{throttle:1},60,false).speed));
    const classic={...car};
    const stop={brake:.7,throttle:1};
    assert.equal(advance(car,stop,1).speed,advance(classic,stop,1,false).speed);
    assert.equal(car.pedal,0);
    advance(car,{throttle:.6},300);
    assert.ok(Math.abs(car.pedal-.6)<.001);
    selectGear(car,'N');
    assert.equal(car.pedal,0);
  }
});

test('carroceria inclina para fora, levanta na arrancada e mergulha ao frear',()=>{
  const rig={roll:{},pitch:{}};
  const pose=(speed,yawRate,longitudinalAcceleration)=>bodyMotion(rig,{speed,yawRate,longitudinalAcceleration},1);
  const right=pose(10,1,3);
  assert.ok(right.roll>0 && right.pitch>0);
  const left=pose(10,-1,-10);
  assert.ok(left.roll<0 && left.pitch<0);
  assert.ok(Math.abs(pose(0,0,0).roll)<.001);
});
