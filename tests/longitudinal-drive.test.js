import test from 'node:test';
import assert from 'node:assert/strict';
import {createVehicleState,stepVehicle,selectGear,pedalResponse,FIXED_STEP,forwardSpeedLimit,reverseSpeedLimit} from '../src/driving.js';
import {createFixedClock} from '../src/frame-timing.js';
import {VEHICLE_CATALOG} from '../src/vehicle-catalog.js';

function advance(car,input,seconds=1,grade=0,smooth=true){
  for(let i=0;i<Math.round(seconds/FIXED_STEP);i++)stepVehicle(car,input,FIXED_STEP,grade,smooth);
  return car;
}

test('pedais dão resolução progressiva sem perder força máxima',()=>{
  for(const linear of [.5,.6]){
    assert.equal(pedalResponse(0,linear),0);
    assert.equal(pedalResponse(1,linear),1);
    let previous=0;
    for(let i=1;i<100;i++){
      const p=i/100, force=pedalResponse(p,linear);
      assert.ok(force>previous&&force<p);
      previous=force;
    }
  }
  assert.equal(pedalResponse(.5,.5),.375);
  assert.equal(pedalResponse(.5,.6),.4);
});

test('tração parcial nunca é inferior à marcha lenta em D ou R',()=>{
  for(const gear of ['D','R'])for(const smooth of [true,false]){
    for(const seconds of [.25,1,4,12]){
      const speeds=[0,.01,.05,.1,.25,.5,1].map(throttle=>
        Math.abs(advance(createVehicleState({gear}),{throttle},seconds,0,smooth).speed));
      for(let i=1;i<speeds.length;i++)assert.ok(speeds[i]>=speeds[i-1]-1e-9,speeds.join(','));
    }
  }
});

test('arranque suave cresce sem salto na força e responde ao pedal solto',()=>{
  const car=createVehicleState({gear:'D'});
  advance(car,{throttle:1},FIXED_STEP);
  assert.ok(car.driveAcceleration>0&&car.driveAcceleration<.2);
  advance(car,{throttle:1},3);
  assert.ok(car.driveAcceleration>2.7);
  const speed=car.speed;
  advance(car,{},FIXED_STEP);
  assert.equal(car.pedal,0);
  assert.ok(car.speed<speed);
});

test('neutro conserva mais embalo que D ou R e ignora acelerador',()=>{
  for(const gear of ['D','R']){
    const speed=gear==='D'?8:-8;
    const engaged=advance(createVehicleState({gear,speed}),{},5);
    const neutral=advance(createVehicleState({gear:'N',speed}),{throttle:1},5);
    assert.ok(Math.abs(neutral.speed)>Math.abs(engaged.speed));
    assert.ok(Math.abs(neutral.speed)<Math.abs(speed));
    assert.ok(neutral.distance>engaged.distance);
    assert.equal(neutral.pedal,0);
    assert.equal(neutral.driveAcceleration,0);
  }
});

test('freio parcial controla a distância e freio total para sem inverter o movimento',()=>{
  for(const gear of ['D','R']){
    const distances=[.2,.5,1].map(brake=>{
      const car=createVehicleState({gear,speed:gear==='D'?10:-10});
      const direction=Math.sign(car.speed);
      for(let i=0;i<120*30 && car.speed!==0;i++){
        stepVehicle(car,{brake,throttle:1},FIXED_STEP,0,true);
        assert.ok(car.speed*direction>=0);
        assert.equal(car.pedal,0);
      }
      assert.equal(car.speed,0);
      assert.equal(car.driveAcceleration,0);
      return car.distance;
    });
    assert.ok(distances[0]>distances[1]&&distances[1]>distances[2],distances.join(','));
  }
});

test('freio segura em repouso na ladeira; P trava e N solta a tração',()=>{
  for(const grade of [-.15,.15])for(const gear of ['D','N','R','P']){
    const held=advance(createVehicleState({gear}),{brake:.5,throttle:1},3,grade);
    assert.equal(held.speed,0);
    assert.equal(held.distance,0);
  }
  const parked=advance(createVehicleState({gear:'P'}),{throttle:1},3,.15);
  assert.equal(parked.speed,0);
  const car=advance(createVehicleState({gear:'D'}),{throttle:1},3);
  assert.ok(selectGear(car,'N'));
  assert.equal(car.pedal,0);
  assert.equal(car.driveAcceleration,0);
  const initial=car.speed;
  advance(car,{throttle:1},1);
  assert.ok(car.speed<initial);
});

test('limites e diferenças de desempenho continuam válidos em todo o catálogo',()=>{
  for(const vehicle of VEHICLE_CATALOG){
    for(const gear of ['D','R']){
      const car=advance(createVehicleState({gear,vehicle}),{throttle:1},90);
      const max=gear==='D'?forwardSpeedLimit(vehicle):reverseSpeedLimit(vehicle);
      assert.ok(Math.abs(car.speed)<=max && Math.abs(car.speed)>=max*.98,
        vehicle.id+' '+gear+' '+car.speed+' / '+max);
    }
  }
});

test('mesma condução longitudinal de 5 a 144 FPS',()=>{
  const results=[5,10,30,60,144].map(fps=>{
    const car=createVehicleState({gear:'D'});
    const clock=createFixedClock(FIXED_STEP);
    for(const [seconds,input] of [[5,{throttle:.7}],[2,{}],[2,{brake:.4}],[2,{throttle:.3}],[2,{brake:1}]]){
      for(let i=0;i<fps*seconds;i++)clock.advance(1/fps,dt=>stepVehicle(car,input,dt,0,true));
    }
    return car;
  });
  assert.ok(results[0].distance>10);
  for(const car of results){
    assert.equal(car.speed,results[0].speed);
    assert.equal(car.distance,results[0].distance);
  }
});
