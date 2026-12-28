import test from 'node:test';
import assert from 'node:assert/strict';
import { VEHICLE_CATALOG, DEFAULT_VEHICLE } from '../src/vehicle-catalog.js';
import { createVehicleState, stepVehicle, vehiclePerformance, forwardSpeedLimit, reverseSpeedLimit, FIXED_STEP, steeringLimit, gameKphToWorldKph } from '../src/driving.js';
const byId=id=>VEHICLE_CATALOG.find(v=>v.id===id);
function simulate(car,seconds,controls,grade=0){
  for(let i=0;i<Math.round(seconds/FIXED_STEP);i++)stepVehicle(car,controls,FIXED_STEP,grade);
  return car;
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('25 veículos têm fichas individuais positivas e compatíveis com o sedã padrão',()=>{
  assert.equal(VEHICLE_CATALOG.length,25);
  const signatures=new Set();
  for(const v of VEHICLE_CATALOG){
    const p=vehiclePerformance(v);
    for(const key of ['maxKph','reverseKph','acceleration','reverseAcceleration','braking'])
      assert.ok(Number.isFinite(p[key])&&p[key]>0,v.id+' '+key);
    assert.ok(p.maxKph>p.reverseKph);
    signatures.add([p.maxKph,p.acceleration,p.braking].join(':'));
  }
  assert.equal(signatures.size,25);
  assert.equal(DEFAULT_VEHICLE.performance.acceleration,2.8);
  assert.equal(DEFAULT_VEHICLE.performance.braking,12);
});
test('todos atingem sua própria máxima em avanço e em ré',()=>{
  for(const vehicle of VEHICLE_CATALOG){
    const forward=simulate(createVehicleState({vehicle,gear:"D"}),50,{throttle:1});
    const reverse=simulate(createVehicleState({vehicle,gear:'R'}),30,{throttle:1});
    close(forward.speed,forwardSpeedLimit(vehicle));
    close(reverse.speed,-reverseSpeedLimit(vehicle));
    assert.ok(Number.isFinite(forward.distance));
    close(forward.speed*3.6,vehicle.performance.maxKph);
  }
});
test('força de motor e frenagem convergem aos valores de cada ficha',()=>{
  for(const vehicle of VEHICLE_CATALOG){
    const p=vehiclePerformance(vehicle);
    const acceleration=simulate(createVehicleState({vehicle,gear:"D"}),2.5,{throttle:1});
    assert.ok(acceleration.driveAcceleration>p.acceleration*.99);
    assert.ok(acceleration.driveAcceleration<=p.acceleration);
    const braking=createVehicleState({vehicle,gear:"D",speed:forwardSpeedLimit(vehicle)});
    simulate(braking,.85,{brake:1,throttle:1});
    assert.ok(braking.driveAcceleration< -p.braking*.99,vehicle.id);
    assert.ok(braking.driveAcceleration>=-p.braking);
    simulate(braking,15,{brake:1,throttle:1});
    assert.equal(braking.speed,0);assert.equal(braking.gear,'D');
    const reversing=createVehicleState({vehicle,speed:-reverseSpeedLimit(vehicle),gear:'R'});
    simulate(reversing,10,{brake:1});
    assert.equal(reversing.speed,0);assert.equal(reversing.gear,'R');
  }
});
test('esportivo acelera mais que sedã; caminhão é mais lento e precisa de maior distância de frenagem',()=>{
  const sport=byId('sedan-sports'),sedan=DEFAULT_VEHICLE,truck=byId('delivery');
  const speeds=[sport,sedan,truck].map(vehicle=>simulate(createVehicleState({vehicle,gear:"D"}),2,{throttle:1}).speed);
  assert.ok(speeds[0]>speeds[1]&&speeds[1]>speeds[2]);
  const stopping=[sport,sedan,truck].map(vehicle=>simulate(createVehicleState({vehicle,gear:"D",speed:50/3.6}),10,{brake:1}).distance);
  assert.ok(stopping[0]<stopping[1]&&stopping[1]<stopping[2]);
});
test('calibração de deslocamento é métrica e direção reduz ângulo acima da faixa antiga',()=>{
  close(gameKphToWorldKph(20),20);close(gameKphToWorldKph(30),30);close(gameKphToWorldKph(40),40);
  assert.ok(steeringLimit(185/3.6)<steeringLimit(26));
});
