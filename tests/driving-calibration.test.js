import test from 'node:test';
import assert from 'node:assert/strict';
import {createVehicleState, stepVehicle, steeringLimit, digitalSteeringRequest, TRAVEL_SCALE, gameKphToWorldKph, worldKphToGameKph} from '../src/driving.js';
import {VEHICLE_CATALOG} from '../src/vehicle-catalog.js';
import {createTravelMeter,chaseFraming} from '../src/frame-timing.js';
import {calmFraming} from '../src/comfort.js';
const sedan=VEHICLE_CATALOG.find(v=>v.id==='sedan');
const STEP=1/120;
function driveAt(kph,steer,seconds=2,vehicle=sedan){
  const speed=kph/3.6,player=createVehicleState({gear:'N',speed,vehicle});
  for(let i=0;i<seconds/STEP;i++){
    player.speed=speed;
    stepVehicle(player,{steer},STEP,0,true);
  }
  return player;
}
const radius=p=>Math.abs(p.speed*TRAVEL_SCALE/p.yawRate);
test('velocity boost matches measured map distance, nominal gauge, and reverse',()=>{
  for(const kph of [20,40,-20]){
    const p=driveAt(kph,0,3),distance=Math.hypot(p.x,p.z);
    assert.ok(Math.abs(distance-Math.abs(kph)*TRAVEL_SCALE/3.6*3)<.01);
    assert.ok(Math.abs(p.distance-distance)<.001);
    assert.equal(Math.sign(-p.z),Math.sign(kph));
    const meter=createTravelMeter(1);
    assert.ok(Math.abs(worldKphToGameKph(meter.sample(3,p.distance))-Math.abs(kph))<.01);
  }
  assert.equal(gameKphToWorldKph(40),56);
});
test('new sedan steering supports urban corners while retaining high-speed stability',()=>{
  const r20=radius(driveAt(20,1)),r30=radius(driveAt(30,1)),r40=radius(driveAt(40,1)),r90=radius(driveAt(90,1));
  assert.ok(r20>2.5&&r20<5);
  assert.ok(r30<8&&r40<13);
  assert.ok(r90>45&&r90>r40*3);
  assert.ok(steeringLimit(30/3.6,sedan)>Math.PI/12);
  assert.ok(steeringLimit(40/3.6,sedan)<steeringLimit(30/3.6,sedan));
});
test('analog steering can hold middle roundabout lane at 30 and 40 km/h',()=>{
  for(const [kph,steer] of [[30,.21],[40,.31]]){
    const r=radius(driveAt(kph,steer));
    assert.ok(r>28&&r<32,`radius ${r} at ${kph}`);
  }
});
test('brief digital input permits small corrections, holding reaches steering lock',()=>{
  for(const kph of [20,30,40]){
    assert.ok(digitalSteeringRequest(.06,kph/3.6)<.30);
    assert.ok(digitalSteeringRequest(.8,kph/3.6)>.99);
  }
  assert.ok(calmFraming(16/9,40/3.6).fov>calmFraming(16/9,20/3.6).fov);
  assert.ok(chaseFraming(16/9,20/3.6).fov>chaseFraming(16/9,0).fov);
});
